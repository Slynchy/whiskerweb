# Notes on `@pixi/3d` 0.1.0

WhiskerWeb's 3D is built on `@pixi/3d`, pinned to 0.1.0. These are the things about that
version that cost more than they look like on WebGL, found while building a playable ad
for low-end phones, each with what a game can do about it today and what we would ask of
the library. They were read from the compiled source (paths are under
`node_modules/@pixi/3d/dist/`); re-check them whenever the pin moves.

None of this is measured on a device here. The counts come from the source and from
counting WebGL calls on a desktop; the GPU time behind them is not visible to a page.

## What to know

### 1. Material uniforms are a texture fetch per pixel

On WebGL every value a material declares under `bindings.material` lives in a data
texture, and the fragment shader reads all of them back for every pixel: one
`texelFetch` per `vec4`, whether or not the pixel's shader uses it
(`core/gl/codegen/glslStructAccessor.mjs`, `materialTextureAccessPluginGl.mjs`). A
material with fourteen uniforms costs fourteen fetches a pixel. There is no uniform
buffer path on WebGL and no switch for one.

**Today:** for a material that covers much of the screen and whose values never change,
write the values into the shader source as constants, one shader bit per set of values
(name the bit after a hash of its source: programs are keyed by bit name). A material
with no fields emits no fetches at all.

### 2. Blended batches are re-sorted every frame

Everything in the transparent pass is sorted by distance each frame
(`core/render-passes/transparent/TransparentRenderPass.mjs`). For a `BatchedMesh3D` that
means every slot is re-keyed, hidden ones included, the order is re-sorted, and when it
has shifted the draw list is rebuilt and an index texture uploaded
(`core/batcher/SortedMesh3DView.mjs`, `core/gl/Mesh3DBatcherGl.mjs`). There is no
per-batch opt-out.

**Today:** when order makes no difference (flat shadows on the ground, additive
particles), use a material in `alphaMode: "mask"` without the alpha-mask bit, set
`material.state.blend = true` and `material.state.depthMask = false`, and put its slots
in `RenderPassBit.OPAQUE`. It blends, is drawn after the scene's own meshes, and uses the
opaque pass's cached draw list.

### 3. Every batch uploads its matrix row every frame

`updateUserBatches` marks each `BatchedMesh3D`'s world-matrix row dirty on every frame,
empty and hidden batches included (`scene/utils/updateView3DScene.mjs`,
`core/batcher/Mesh3DBatch.mjs`): one small texture upload per batch per frame. Range
marks (`matrices.update`, `instanceData.update`) are not diffed either, and a span of
4,096 texels or more is widened to whole rows.

**Today:** fewer, larger batches; mark only the live range, and only when something
moved.

### 4. A real-time shadow map is the whole scene again

One shadow-casting light redraws every caster into the shadow map each frame, and every
lit pixel samples it. Nothing is allocated or drawn when no light has `castShadow`.

**Today:** for scenery that does not move under a light that does not move, bake the
shadows. The template's `tools/bake_shadows.py` writes a mask to sample by world
position.

### 5. Lit materials pay for the light loop and a colour round trip

A lit material runs the clustered light loop for every pixel even when its shading only
needs a direction, and its colour is encoded with `pow(c, 1 / 2.2)` at the end
(`core/shader/bits/tonemapping/srgbEncodeBit.mjs`). A shader that works in display space
has to convert to linear first only to be converted back, and the exact sRGB curve does
not cancel against a 2.2 gamma, so dark tones come out lifted.

**Today:** `lit = false` and `colorSpace = "display"` on a material (with tone mapping
`"none"`, no fog, no vertex colours) skips both. Write `albedo` in the material slot.

### 6. A lower 3D resolution than the canvas adds a pass

A view whose resolution differs from the canvas's is drawn off-screen and copied up with
a full-screen pass (`scene/View3D.mjs`, `scene/utils/createDefaultGraph3D.mjs`). So does
any post effect.

**Today:** lower the whole canvas with `maxDevicePixelRatio` before reaching for
`view3d.maxResolution`, and keep the two equal unless the 2D layer has to stay sharper.

### 7. A WebGL-only single-file build still carries most of the library

Measured on a playable ad (minified, 0.1.0): `@pixi/3d` is about 600 KB. Removing the
WebGPU backend, which the library loads through `import()` and a single-file build
therefore always includes, takes off about 55 KB; importing by name instead of through
the namespace and dropping unused framework code takes off about 100 KB more. What is
left, about 460 KB, includes things an unlit WebGL game never runs: the PBR material and
its bits (35 KB) because the glTF loader constructs one per material, image-based
lighting (12 KB) and pointer picking (25 KB) because the view's pipe and `View3D` import
them directly, and the WGSL text that shares a module with each GLSL shader bit.

**Today:** the framework's `build/trim.js` (an esbuild plugin) removes the WebGPU
backend. The rest stays.

## What we would ask upstream

Drafts for https://github.com/pixijs/3d/issues. Not filed.

### A. A uniform path for material values on WebGL

> **Material uniforms on WebGL cost one `texelFetch` per field per fragment**
>
> In 0.1.0 the WebGL backend always compiles the merged form, so `bindings.material`
> values are read from `uMaterialStorage` in `getMaterial()` for every fragment, all
> fields, used or not. A full-screen material with 14 `vec4` fields does 14 fetches a
> pixel, which is a heavy fixed cost on tile-based mobile GPUs.
>
> Would you consider either of:
> - reading the material in the vertex stage and passing it on as `flat` varyings where
>   the field count allows, or
> - an opt-in per material (`uniforms: "direct"`) that binds its values as plain
>   uniforms, accepting that such materials do not merge into one draw?
>
> Workaround we use: bake constant values into the shader source, one bit per material.

### B. Let a batch opt out of transparent sorting

> **`BatchedMesh3D`: a way to skip per-frame distance sorting in the transparent pass**
>
> Slots in `RenderPassBit.TRANSPARENT` are re-keyed and re-sorted every frame, and the
> draw list is rebuilt and its index texture re-uploaded whenever the order moves. For
> content where order does not matter (coplanar decals and blob shadows, additive
> effects) this is pure overhead: with ~1,700 slots it is several O(N) passes and an
> upload on most frames.
>
> A `sort: "none"` option on the batch (or on the material) would cover it. Today the
> only route we found is a `"mask"` material with `state.blend = true` placed in the
> opaque pass, which works but reads as a trick.

### C. Static batches

> **`BatchedMesh3D`: skip the per-frame matrix-row upload for batches that did not move**
>
> `updateUserBatches` calls `writeBatchWorldMatrix` → `markDirty` for every batch on
> every frame, so each batch costs a small `texSubImage2D` per frame even when it is
> empty, hidden or static. Comparing against the last written matrix, or a `static`
> flag, would remove them.

### D. Let a WebGL-only build leave out what it does not use

> **Bundle size: PBR, IBL, picking and WGSL are pulled into every build**
>
> In a single-file WebGL-only build (playable ads have a hard size limit) we can remove
> `core/gpu` by stubbing the dynamic import in `init`, but roughly 100 KB more is
> reachable only because of static imports from code every scene runs:
> - `processMaterials` imports `Material3D`, so the PBR bits come with the glTF loader
>   even when every material is replaced after loading. A material factory option on the
>   loader, or creating PBR materials through a registered extension, would let them
>   tree-shake.
> - `View3DPipeGl` imports the IBL cubemap and BRDF LUT generators, and `View3D` imports
>   `EventBoundary3D`; both could be extensions installed by `init`, like the backends.
> - Shader bits hold GLSL and WGSL in one module, so neither can be dropped.
>
> An entry point without the WebGPU backend (`@pixi/3d/webgl`) would also make the first
> step possible without a bundler plugin.
