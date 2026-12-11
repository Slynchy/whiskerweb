![WhiskerWeb Logo](http://slynch.xyz/images/whiskerweb_256.png)

# WhiskerWeb
A TypeScript ECS framework built on-top of PixiJS v8 for interactive 2D and 3D WebGPU/WebGL rendering or game development. Long live catto.

### Why use WhiskerWeb?
- **Flexibility**: WhiskerWeb extends PixiJS with ECS functionality as well as lots of other useful QoL features for developing on web, but you can happily ignore the ECS entirely and use PIXI directly.
- **Speed**: Utilising PIXI v8, WhiskerWeb was designed to make full use of cutting-edge WebGPU technology.
- **2D and 3D together**: 3D scenes (glTF models, lights, shadows, PBR materials) are built on the official [PixiJS 3D](https://github.com/pixijs/3d) and sit on the same stage as your 2D sprites and UI.
- **Ease of Use**: Simply install the module, instantiate the engine, and start making your game state!

### Dependencies

- Always-used dependencies:
  - [PixiJS v8](https://pixijs.io/) (8.23 or later)
  - [PixiJS 3D](https://github.com/pixijs/3d) (`@pixi/3d`, currently in open beta, so its API can still change between releases. It is pinned to an exact version, 0.1.0, for that reason: move it on deliberately, and re-read [docs/pixi3d-notes.md](docs/pixi3d-notes.md) when you do)
- Optional dependencies, which are only in a game's bundle if the game imports them:
  - [CapacitorJS](https://capacitorjs.com/)
  - [Firebase](https://firebase.google.com/)
  - [GameAnalytics](https://gameanalytics.com/)
  - [PixiJS Sound](https://pixijs.io/sound/docs/) (`@pixi/sound`)
  - [Pixi-Filters](https://pixijs.io/pixi-filters/docs/)
  - [Stats.js](https://github.com/mrdoob/stats.js)
  - [ESLint](https://eslint.org/)

## Getting started
Simply clone `Slynchy/whiskerweb-template` to get started. It carries this framework as a git submodule and compiles it from source, so there is nothing to build or link:
```bash
git clone https://github.com/Slynchy/whiskerweb-template.git
cd whiskerweb-template
npm run setup    # fetches the submodule and installs both sets of dependencies
npm start        # dev server with live reload
```
See [Building a game](#building-a-game) for the other commands.

The template can also use the framework as an npm package instead of the submodule: run `npm run setup:npm` in place of `npm run setup`. Nothing else changes; the commands are the same. The submodule suits working on the framework alongside a game (its source is compiled with the game, so an edit shows up on the next rebuild), the package suits everything else.

In a project of your own, install it like any package:
```bash
npm install whiskerweb
```
`pixi.js` is a peer dependency, which npm installs with it. The analytics, platform and filter packages are optional peers: install the ones you import (`firebase` for `"whiskerweb/firebase"`, `gameanalytics`, the `@capacitor/...` packages, `pixi-filters`). The package is ES modules for a bundler, with type declarations; [Building a game](#building-a-game) has the build that comes with it.

Or clone this repository and build it yourself:
```bash
git clone [this repo]
cd whiskerweb
npm ci
npm run build

npm link
```

Once you have the module installed, you can import the engine and start using it in your project:
```typescript
import { Engine, State } from "whiskerweb";

class MyGameState extends State {
  onAwake(): void {}
  onResize(): void {}
  onStep(): void {}
  preload(): void {}
  onDestroy(): void {}
}

async function main() {
  const engine = new Engine();
  await engine.init(
    new MyGameState(),
  );
}

main();
```

### Notes
- Do not install PIXI via npm; instead, import the PIXI exports from `whiskerweb` directly.
  - The same goes for PixiJS 3D: the common classes (`View3D`, `Mesh3D`, `Model3D`, `Material3D`, `Vector3`, ...) are exported by name, and the complete APIs are available as the `PIXI3D` (`@pixi/3d`) and `PIXI3DExtras` (`@pixi/3d/extras`) namespaces. Prefer the names: reaching anything through a namespace makes the bundler keep the whole library (see [Keeping the download small](#keeping-the-download-small)).
- `@pixi/3d` ships ES modules with a package `exports` map, so projects using TypeScript need TypeScript 5+ and `"moduleResolution": "bundler"`.
- `HelperFunctions` is a class of useful static functions for development, from older versions of the framework.
  - `Helpers` is the newer home for helper functions, and is a namespace for helper functions.

## Building a game

The build is part of the framework, in `build/`, so that every game made from the template shares one copy of it. A game's `esbuild.config.js` holds only its settings and hands them to `build/project.js`, which documents each of them:

```js
// whiskerweb installed from npm
const { createProject } = require("whiskerweb/build/project.js");

const project = createProject({ root: __dirname, port: 8080, trim: TRIM });
module.exports = project;
if (require.main === module) project.run();
```

The template's config passes one more setting, `framework: require("./whiskerweb.paths")`, which is how it finds a checkout of the framework (the submodule) to compile from source, and falls back to the npm package when there is none. For the asset imports to type-check, a project's `tsconfig.json` lists `./node_modules/whiskerweb/build/types` in `typeRoots`, as the template's does.

| Command (template) | What it does |
|---|---|
| `npm start` | Development: rebuilds on change, serves `.dev/` on the first free port, reloads the browser |
| `npm run build` | Production build into `dist/`: `bundle.js`, `index.html` and the assets folder |
| `npm run build:playable` | Production build as one file, `dist/index.html`, as playable-ad networks ask for: the script is inlined into the page and the assets are carried inside the script |
| `npm run analyze` | What the minified script is made of, by package (`-- pixi.js` for one package by folder, `-- --single-file` to count embedded assets) |

A game that is only ever a playable sets `singleFile: true`, so that `npm run build` makes the single file, and `maxBytes` to fail the build when the file outgrows the network's limit.

Assets reach a game in two ways, and both work in every kind of build:

- **Loaded by path** from the assets folder (`path: "models/fox.glb"` in `loadAssets`). The folder is copied beside the script and its files are fetched when the game runs. In a single-file build every file in the folder is embedded instead, used or not, and `loadAssets` finds them there; a path that is not among them is an error saying so. Only what goes through `loadAssets` is found this way, and a file that pulls in others by address (a `.gltf` with separate buffers, a sprite sheet and its image) cannot work from inside one file.
- **Imported by name** (`import fox from "../assets/models/fox.glb"`, then `path: fox`). The file is embedded in the script in every build, and only if the game uses it, which is the way to keep a playable small. The import gives an `IEmbeddedAsset` (`bytes`, `url`, `type`, `size`); TypeScript knows that from `build/types`, which the template's `tsconfig.json` lists under `typeRoots`. `build/manifest.js` can write the imports for whole folders (`manifest` in the settings, then `node esbuild.config.js --manifest`).

The other pieces in `build/` are `trim.js` and `embed.js`, described under [Keeping the download small](#keeping-the-download-small).

## 3D

Every `Scene` can hold 3D objects next to its 2D ones. The scene creates a 3D view the first time you use it, so 2D-only states pay nothing for it. The view is an ordinary Pixi display object at the bottom of the scene's stage, which means anything 2D you add (HUD, menus, text) draws over the 3D and receives the pointer first.

```typescript
import {
  Engine, GameObject3D, Light3DComponent, LoaderType, Mesh3DComponent,
  Model3DComponent, OrbitCameraComponent, State,
} from "whiskerweb";

class My3DState extends State {
  preload(engine: Engine): Promise<void> {
    // Models and environments load like any other asset
    return engine.loadAssets([
      { key: "robot", path: "models/robot.glb", type: LoaderType.MODEL },
      { key: "sky", path: "env/sky.hdr", type: LoaderType.ENVIRONMENT },
    ]);
  }

  onAwake(engine: Engine): void {
    // Lights the scene from every direction; `true` also draws it as the skybox
    this.scene.setEnvironment3D("sky", true);

    const sun = new GameObject3D("Sun");
    sun.addComponent(new Light3DComponent({ type: "directional", intensity: 3, castShadow: true }));
    sun.position.set(8, 14, 6);
    sun.lookAt({ x: 0, y: 0, z: 0 });
    this.scene.addObject(sun);

    const ground = new GameObject3D("Ground");
    ground.addComponent(new Mesh3DComponent({
      geometry: { type: "plane", width: 40, height: 40 },
      material: { baseColor: 0x7f8f6a, roughness: 0.95 },
      rotation: { x: -Math.PI / 2, y: 0, z: 0 }, // planes face +Z; lay it flat
    }));
    this.scene.addObject(ground);

    const robot = new GameObject3D("Robot");
    robot.addComponent(new Model3DComponent({
      source: "robot", fitHeight: 1.8, align: "floor", autoPlay: true,
    }));
    this.scene.addObject(robot);

    this.scene.camera3d.position.set(0, 4, 10);
    const rig = new GameObject3D("CameraRig");
    rig.addComponent(new OrbitCameraComponent({ target: { x: 0, y: 1, z: 0 } }));
    this.scene.addObject(rig);
  }

  onResize(): void {}
}
```

### 3D building blocks

| Class | What it does |
| --- | --- |
| `GameObject3D` | The 3D `GameObject`: a scene node with a full 3D transform that components attach to. Add it with `scene.addObject()` or parent it under another 3D node. |
| `Component3D` | Base class for your own 3D components (see below). |
| `Mesh3DComponent` | Draws a built-in shape (`"cube"`, `{ type: "sphere", radius: 2 }`, ...) or your own geometry, with a material given as an instance or as a plain object. |
| `Model3DComponent` | Shows a loaded glTF model and plays its animations: `play(name, { fade, loop, speed })`, `stop()`, `animationNames`, `paused`. `fitHeight` / `fitSize` / `align` size and place models that come in arbitrary units. |
| `Light3DComponent` | Directional, point, spot or ambient light, with shadows (`castShadow`). |
| `Camera3DComponent` | Makes its object the view's camera. The scene's built-in camera (`scene.camera3d`) takes over again when it is deactivated, destroyed or removed. |
| `OrbitCameraComponent`, `FPSCameraComponent` | Mouse / touch / keyboard control of the view's camera. |
| `Sprite3DComponent` | A textured billboard inside the 3D scene, which geometry can hide. |
| `BatchedMesh3DComponent` | Thousands of copies of a mesh from one node, in as little as one draw call. |
| `ParticleSystem3DComponent` | GPU-simulated particles (fire, smoke, sparks). |
| `buttonify3D` | `buttonify` for 3D objects: click, hover and drag with `ev.hit3D` telling you where the ray struck. |

On the scene: `scene.view3d` (the `View3D`, for tone mapping, fog, shadow quality and post-processing `passes`), `scene.stage3d` (the root for 3D content), `scene.camera3d`, `scene.createView3D(options)`, `scene.setEnvironment3D()`, `scene.hasView3D()` and `scene.destroyView3D()`.

On the engine: `getModel(key)`, `hasModel(key)`, `getEnvironment(key)`, `unloadAndDestroyAsset(key)`, `setResolution(value)` and `setMaxDevicePixelRatio(value)`. The config accepts `view3d` (defaults for every scene's view), `resolution`, `maxDevicePixelRatio`, `defaultCameraType`, `dracoDecoder` (to self-host the Draco decoder) and `rendererOptions`.

### Running well on phones

3D cost is mostly the number of pixels shaded, and phone screens are very dense (a `devicePixelRatio` of 2.5 to 3.5 is common) while their GPUs are modest. Three things keep that under control:

- **Give the page a viewport meta tag**: `<meta name="viewport" content="width=device-width, initial-scale=1.0">`. Without one a phone lays the page out about 980px wide, and the game then renders at several times the screen's real resolution. The engine warns in the console when the tag is missing.
- **Cap the canvas resolution** with the config's `maxDevicePixelRatio` (2 is a good value). This affects 2D and 3D alike. By default the canvas follows the screen's `devicePixelRatio`, which the engine reads itself (the config's old `devicePixelRatio` field is deprecated and no longer needed); set `resolution` to a number instead for a fixed value on every screen.
- **Cap the 3D resolution separately** with `maxResolution`, in the config's `view3d` or in `scene.createView3D({ maxResolution: 1.5 })`. The 3D scene is drawn at no more than that many texels per CSS pixel and scaled up, while 2D drawn over it (HUD, text) stays at the canvas's full sharpness. It can be changed at runtime through `scene.layer3d.maxResolution`.

`Helpers.isMobile()` tells you when you are on a phone or tablet, for choosing lighter settings: after resolution, the next most expensive things are post-processing effects such as bloom, then shadows (`shadowQuality`, the number of `cascades`, and how many objects cast them).

Measure rather than guess: `showRenderStats: true` in the config puts the frame time, draw calls, triangles, texture uploads and render-target binds in a corner of the page (`ENGINE.renderStats.sample` has the same numbers for a log or a test). A desktop holds 60 fps long after a phone has given up, so the counts are what to watch. What the 3D library does that costs more than it looks like on WebGL, and what to do about each, is written up in [docs/pixi3d-notes.md](docs/pixi3d-notes.md).

Some of the cost is better removed from the assets than from the code. The template's `tools/` folder has three offline Python tools for that (its `README.md` explains each): `simplify_mesh.py` cuts a model's triangles, `bake_shadows.py` turns the shadows of scenery that never moves into a mask the ground's shader reads, and `bake_vertex_animation.py` stores a skinned character's animation in a texture so that a crowd of it is drawn instanced, with no bones. `npm run analyze` there lists what the built bundle is made of.

### Keeping the download small

The libraries are most of a small game's code, and a bundler removes less of them than you would expect. `npm run analyze` in a game lists what the bundle is made of, by package, or by folder inside one (`npm run analyze -- pixi.js`). These decide most of it:

- **Import by name.** `import { createLightingBit } from "whiskerweb"` costs what `createLightingBit` needs. `PIXI3D.createLightingBit` costs all of `@pixi/3d`, because a bundler cannot see which members of a re-exported namespace are read. The same goes for `PIXI3DExtras`. If a name you need is not exported, add it to the framework's `src/index.ts`.
- **Leave out the backends and systems the game does not use.** Pixi and `@pixi/3d` load every renderer "on demand", which in a single-file build means all of them are included. The framework's `build/trim.js` is an esbuild plugin that removes them; a game's `esbuild.config.js` has its options in `TRIM`. `renderer: "webgl"` drops the WebGPU backend of both libraries and the 2D-canvas fallback (about 135 KB minified), and the game then runs on WebGL everywhere. `drop: ["accessibility", "dom", "filters"]` drops optional Pixi systems (about 35 KB), and `forbid: [...]` names packages that must not be in the bundle at all. Using something that was left out fails the build and points at the line: a filter of any kind, a `DOMContainer`, an `accessible` property, the WebGPU renderer. The one thing a build cannot see is a sprite used as a mask once filters are dropped; that stops with an error saying so when it is first drawn (masks drawn with `Graphics` are unaffected).
- **Services are in a game only if it imports them.** The engine itself refers to no analytics, platform SDK or sound library; a game that wants one imports it and hands it over, and a game that does not carries none of it (together they are about 470 KB minified). Each has an entry point of its own, and its packages are optional peer dependencies that the game installs:
  - analytics: `analytics: [new GameAnalytics()]` (from `"whiskerweb/gameanalytics"`) or `analytics: [firebaseAnalytics(firebaseOptions)]` (from `"whiskerweb/firebase"`; it starts Firebase too) in the config, or `ENGINE.addAnalyticsModule(...)` later;
  - a platform: `gamePlatform: CapacitorSDK` (from `"whiskerweb/capacitor"`), the class or an instance rather than a name;
  - filters: `"whiskerweb/filters"` re-exports `pixi-filters`;
  - sound through `@pixi/sound`: `AudioSingleton.playSound(...)`, from `whiskerweb` itself.

  The old spellings (`gamePlatform: "capacitor"`, `autoInitFirebase: true`, `HelperFunctions.playSound`, `ENGINE.initializeFirebaseAnalytics()`, `Filters` from `whiskerweb`) no longer type-check, so a game that used them is told at build time.
- **Embedded assets are packed, not base64.** A single-file build (a playable ad) carries its assets as text inside the script, as does any asset a game imports by name (see [Building a game](#building-a-game)). esbuild's own `dataurl` and `binary` loaders would write base64, a third larger than the file. The framework's `build/embed.js` plugin, which the build uses, does three things instead:
  - it writes base 91, 23% larger than the file, and still nothing but printable ASCII;
  - it deflates any file that shrinks (fonts by about 40%; images and audio are compressed already), and the page undoes it with a small inflate of its own, so nothing depends on what the browser provides;
  - it packs models (`.glb`) to about a fifth of their size. Positions, normals and texture coordinates are rounded to a grid and stored as differences between neighbouring vertices, and the page rebuilds an ordinary GLB with the same layout, vertex order and float attributes, so code that reads a model's geometry is unaffected. The rounding is the one lossy step: `embedAssets({ models: { position: 14, normal: 9, uv: 12 } })` are the defaults (bits across each mesh's size, and per unit), at which a vertex moves by at most 1/8000 of its mesh's size; `models: false` keeps models exact, at about half their size. Skin weights, morph targets, animations and vertex colours are never rounded.

  Every file is decoded again during the build, by the code the page will run, and compared; a difference fails the build. A game whose models are packed this way does not need the meshopt decoder (26 KB): `drop: ["meshopt"]` in `TRIM` leaves it out, and the build fails if a bundled model does need it.

The framework itself is marked free of side effects (`"sideEffects": false` in its `package.json`), so the parts of it a game does not use are left out, along with whatever they alone needed from the libraries. Keep it true: a framework module must not do anything merely by being imported.

What cannot be removed today, because the 3D library refers to it from code every game runs: its PBR material and image-based lighting (the glTF loader creates PBR materials), pointer picking, and the WGSL half of its shader sources. Those are written up as a request in [docs/pixi3d-notes.md](docs/pixi3d-notes.md).

### Writing a 3D component

```typescript
import { Component3D, System } from "whiskerweb";

class SpinSystem extends System {
  public static onStep(_dt: number, component: SpinComponent): void {
    // 3D objects and systems are stepped in seconds
    component.parent.rotation.y += component.speed * _dt;
  }
}

class SpinComponent extends Component3D {
  public static readonly id: string = "SpinComponent";
  protected static readonly _system: typeof System = SpinSystem;
  constructor(public speed: number = 1) { super(); }
}
```

### Things worth knowing
- **Forward is +Z.** Models face +Z, `lookAt` aims +Z at its target, and lights and cameras added through components shine / look along their object's +Z too. (Raw `@pixi/3d` lights and cameras look down -Z; the components turn their node so one rule covers everything.)
- **`rotation` and `quaternion` are two views of one orientation**, and whichever was written last wins. After `lookAt` (which writes the quaternion), turn an object with `quaternion.multiply(...)` rather than `rotation.y += ...`.
- **Sharing is what makes it fast.** Meshes that use the same geometry and the same kind of material are drawn together in one instanced call. Built-in shapes requested through `Mesh3DComponent` / `getGeometry3D` are shared automatically, and every model built from one loaded source shares its geometry, materials and textures.
- **Destroying a `GameObject3D` destroys its children and components**, but leaves geometry, materials and textures alone since they are usually shared. Materials a component built from a plain-object spec are destroyed with it; loaded assets are freed with `ENGINE.unloadAndDestroyAsset(key)`.
- **Animation, particles and camera controllers run on the engine's ticker**, so they pause with the engine and while their object is inactive (`isActive(false)`).
- **An HDR environment needs a filmic curve**: set `toneMapping: "aces"` (in the config's `view3d` or `scene.createView3D`) or bright areas clip to white.
- **Transparent textures need `alphaMode: "blend"` or `"mask"`** on their material; the default `"opaque"` draws transparent texels black.
- **3D is stepped in seconds.** `GameObject3D.onStep(_dt)` and the systems of 3D components are handed the frame's length in seconds (`ENGINE.deltaSeconds`). 2D `GameObject`s and their systems still get it in 60ths of a second (`ENGINE.deltaTime`), as they always have.
- **A texture's wrap and filter are set where you fetch it**: `ENGINE.getTexture("sand", { wrap: "repeat", filter: "nearest" })`. The config's `scaleMode` is the default filter for everything loaded.
- **A material with a shader of your own is a `ShaderMaterial3D<{ ...uniforms }>`**, which types its `data` after the uniforms your shader bits declare, so they are set without casts.
- A `stepChildren = false` flag on a `GameObject3D` stops the scene looking for steppable objects beneath it, which is worth setting on the root of a very large static hierarchy.

### Project structure

* Assets - `./src/assets/**/*`
  * Contains required templates for the game (e.g. `index.html`, `main.css`, etc.)
* Config - `./src/config/whiskerConfig.ts`
  * Contains the interface for configuring the engine on initialization.
* Components - `./src/engine/Components/**/*`
  * Contains the base ECS components for the engine.
* Systems - `./src/engine/Systems/**/*`
  * Contains the base ECS systems for the engine.
* 3D - `./src/engine/GameObject3D.ts`, `./src/engine/Component3D.ts`, `./src/engine/Scene3DLayer.ts`, `./src/engine/Render3D/**/*`
  * The 3D game object and component base classes, the scene's 3D view, and the shared geometry / material helpers.
  * 3D components and systems live alongside the 2D ones, with `3D` in their names.
* Build - `./build/**/*`
  * The esbuild build every game shares (`project.js`), and its parts: `trim.js`, `embed.js`, `manifest.js`, and the type declarations for imported assets.
* Engine - `./src/engine/Engine.ts`
  * Contains the main engine class.
  * Globally accessible with `ENGINE`.
* Platform bindings - `./src/engine/PlatformSDKs.ts`
  * Contains the interface for platform-specific SDKs.
* Helpers/HelperFunctions - `./src/engine/HelperFunctions/**/*`
  * Contains all the helper functions for the framework.
* Savers - `./src/engine/Savers/**/*`
  * Contains the base classes for saving and loading game states to storage
  * (Currently only LocalStorageSaver)
* Types - `./src/engine/Types/**/*`
  * Contains the base types for the engine.
* Savers - `./src/engine/ModularPathFinding/**/*`
  * Some helper functions for pathfinding.

## Project terminology

* `Engine` - The main funnel for all framework functionality. This is passed as a reference to most `onSomething` functions.
* `GameObject` - Essentially a `Container` from PIXI, but can have components added to it. Prefabs should extend this.
* `GameObject3D` - The same idea in 3D: a `Container3D` from PixiJS 3D that can have (3D) components added to it.
* `Component` - A relatively-small class that contains as little logic as possible.
  * Preferably only holds data, but for abstracting PIXI, it's often unavoidable to require some logic to sync the component abstraction with the library implementation.
* `Scene` - A container for multiple GameObjects, 2D and 3D (e.g. `Level`, `WorldMap`)
* `State` - An abstraction beyond Scene to represent areas of a game (e.g. `Init`, `Game`, `MainMenu`)
  * **Note**: Adding a GameObject to an active scene of an active state will automatically call `onStep` every frame.
* "Step" - A single frame, handled by the framework abstracting `PIXI.Ticker`