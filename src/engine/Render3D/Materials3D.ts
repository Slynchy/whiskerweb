import {
  BaseMaterial3D,
  BaseMaterial3DOptions,
  MaterialData,
  FlatMaterial,
  FlatMaterialOptions,
  Material3D,
  Material3DOptions,
  PhongMaterial,
  PhongMaterialOptions,
} from "@pixi/3d";
import { ToonMaterial, ToonMaterialOptions } from "@pixi/3d/extras";
import { Texture } from "pixi.js";

/**
 * A texture, or the key of one loaded through the engine (`ENGINE.getTexture(key)`)
 */
export type TTextureRef = Texture | string;

type TFeatureGroup =
  | "emissive"
  | "specular"
  | "iridescence"
  | "transmission"
  | "clearcoat"
  | "sheen"
  | "anisotropy";

type TWithTextureRefs<T> = {
  [K in keyof T]: NonNullable<T[K]> extends Texture ? TTextureRef : T[K];
};

type TWithNestedTextureRefs<T> = {
  [K in keyof T]: K extends TFeatureGroup
    ? TWithTextureRefs<NonNullable<T[K]>>
    : NonNullable<T[K]> extends Texture
      ? TTextureRef
      : T[K];
};

/**
 * Plain-object description of a material. The options are those of the matching
 * `@pixi/3d` material, except that every texture may be given as an engine texture key:
 *
 * ```ts
 * { baseColor: 0xdd4444, roughness: 0.6 }                         // PBR (the default)
 * { baseColorTexture: "crate", normalTexture: "crate_normal" }    // textured PBR
 * { type: "flat", baseColorTexture: "sign", alphaMode: "blend" }  // unlit
 * { type: "toon", baseColor: 0x66ccff, bands: 3 }
 * ```
 */
export type TMaterial3DSpec =
  | ({ type?: "pbr" } & TWithNestedTextureRefs<Material3DOptions>)
  | ({ type: "flat" } & TWithNestedTextureRefs<FlatMaterialOptions>)
  | ({ type: "phong" } & TWithNestedTextureRefs<PhongMaterialOptions>)
  | ({ type: "toon" } & TWithNestedTextureRefs<ToonMaterialOptions>);

const FEATURE_GROUPS: ReadonlyArray<string> = [
  "emissive",
  "specular",
  "iridescence",
  "transmission",
  "clearcoat",
  "sheen",
  "anisotropy",
];

/**
 * Resolves a texture reference: keys are looked up in the engine's loaded textures
 * (a missing key warns and gives `Texture.EMPTY`), textures are returned as they are
 */
export function resolveTexture3D(ref: TTextureRef): Texture {
  return typeof ref === "string" ? ENGINE.getTexture(ref) : ref;
}

function isTextureKey(key: string): boolean {
  return key === "texture" || key.endsWith("Texture");
}

function resolveTextureRefs(
  source: Record<string, unknown>,
  depth: number,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(source)) {
    const value = source[key];
    if (depth === 0 && key === "type") continue;
    if (typeof value === "string" && isTextureKey(key)) {
      out[key] = resolveTexture3D(value);
    } else if (
      depth === 0 &&
      value &&
      typeof value === "object" &&
      FEATURE_GROUPS.indexOf(key) !== -1
    ) {
      out[key] = resolveTextureRefs(value as Record<string, unknown>, 1);
    } else {
      out[key] = value;
    }
  }
  return out;
}

/**
 * Builds a material from a plain-object spec, resolving texture keys through the engine.
 * Each call makes a new material, so the caller owns it (and should destroy it).
 */
export function createMaterial3D(spec: TMaterial3DSpec = {}): BaseMaterial3D {
  const options = resolveTextureRefs(spec as Record<string, unknown>, 0);
  switch (spec.type) {
    case "flat":
      return new FlatMaterial(options as FlatMaterialOptions);
    case "phong":
      return new PhongMaterial(options as PhongMaterialOptions);
    case "toon":
      return new ToonMaterial(options as ToonMaterialOptions);
    case "pbr":
    default:
      return new Material3D(options as Material3DOptions);
  }
}

/**
 * A material drawn by shader bits of your own, with its uniforms typed.
 *
 * The values a bit declares under `bindings.material` appear on the material's `data`,
 * but nothing tells TypeScript what they are called. Naming them here does:
 *
 * ```ts
 * const glow = new ShaderMaterial3D<{ glow: number[] }>(
 *   { textures: { glowTex }, descriptor: { bitsGpu: [glowBit], bitsGl: [glowBit] } },
 *   { glow: [0, 0.5, 1, 2] },
 * );
 * glow.data.glow = [0, 0.5, 1, 1.5]; // checked, and re-uploaded
 * ```
 *
 * A vector uniform is replaced whole, as above: writing one element of the array it
 * hands back does not reach the GPU.
 */
export class ShaderMaterial3D<TUniforms extends object> extends BaseMaterial3D<
  MaterialData & TUniforms
> {
  /**
   * @param _options The material's options: its textures, and the shader bits under
   * `descriptor`
   * @param _uniforms Starting values for its uniforms
   */
  constructor(_options: BaseMaterial3DOptions, _uniforms?: Partial<TUniforms>) {
    super(_options);
    if (_uniforms) this.setUniforms(_uniforms);
  }

  /** Sets several uniforms at once */
  public setUniforms(_values: Partial<TUniforms>): this {
    Object.assign(this.data, _values);
    return this;
  }
}

/**
 * A material resolved from either an instance or a spec, and whether it was created here
 */
export interface IResolvedMaterial3D {
  material: BaseMaterial3D;
  /**
   * True when the material was built from a spec, so whoever asked for it must destroy it
   */
  owned: boolean;
}

export function resolveMaterial3D(
  value?: BaseMaterial3D | TMaterial3DSpec,
): IResolvedMaterial3D {
  if (value instanceof BaseMaterial3D) {
    return { material: value, owned: false };
  }
  return { material: createMaterial3D(value || {}), owned: true };
}
