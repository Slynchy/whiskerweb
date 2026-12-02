import {
  AmbientLight,
  AmbientLightOptions,
  DirectionalLight,
  DirectionalLightOptions,
  Light,
  LightShadow,
  PointLight,
  PointLightOptions,
  SpotLight,
  SpotLightOptions,
} from "@pixi/3d";
import { Color, ColorSource } from "pixi.js";
import { Component3D, hasOwnRotation } from "../Component3D";

type TOmitGraph<T> = Omit<T, "parent" | "children">;

export type TLight3DComponentOptions =
  | ({ type?: "directional" } & TOmitGraph<DirectionalLightOptions>)
  | ({ type: "point" } & TOmitGraph<PointLightOptions>)
  | ({ type: "spot" } & TOmitGraph<SpotLightOptions>)
  | ({ type: "ambient" } & TOmitGraph<AmbientLightOptions>);

/**
 * Makes the GameObject3D a light source.
 *
 * - `"directional"` (default): a sun. Shines along the object's forward (+Z) axis, so
 *   `gameObject.lookAt(target)` aims it; its position doesn't matter.
 * - `"point"`: shines in every direction from the object's position, out to `range`.
 * - `"spot"`: a cone along the object's forward axis (`coneAngle`, `penumbra`, `range`),
 *   also aimed with `gameObject.lookAt(target)`.
 * - `"ambient"`: flat fill light from everywhere.
 *
 * A raw `@pixi/3d` light shines down its own -Z. The component turns its light node
 * half a turn so that the GameObject3D's forward is the light's direction, the same
 * axis `lookAt` aims and models face. Passing your own `rotation`, `quaternion` or
 * `angle` in the options replaces that and positions the node as given.
 *
 * Shadows need `castShadow: true` here plus `castShadow` / `receiveShadow` on meshes
 * (both on by default); the view's `shadowQuality` sets their resolution. Directional,
 * point and spot intensities are divided by pi, so a sun around 3 lights a surface fully.
 */
export class Light3DComponent<
  TLight extends Light = Light,
> extends Component3D<TLight> {
  public static readonly id: string = "Light3DComponent";

  constructor(_options: TLight3DComponentOptions = {}) {
    super();
    const { type, ...lightOptions } = _options;
    let light: Light;
    switch (type) {
      case "point":
        light = new PointLight(lightOptions as PointLightOptions);
        break;
      case "spot":
        light = new SpotLight(lightOptions as SpotLightOptions);
        break;
      case "ambient":
        light = new AmbientLight(lightOptions as AmbientLightOptions);
        break;
      case "directional":
      default:
        light = new DirectionalLight(lightOptions as DirectionalLightOptions);
        break;
    }
    const aimed = light.type === "directional" || light.type === "spot";
    if (aimed && !hasOwnRotation(lightOptions)) {
      light.rotation.set(0, Math.PI, 0);
    }
    this._node = light as TLight;
  }

  public get light(): TLight {
    return this._node;
  }

  public get color(): Color {
    return this._node.color;
  }

  public set color(_color: ColorSource) {
    this._node.color = _color;
  }

  public get intensity(): number {
    return this._node.intensity;
  }

  public set intensity(_val: number) {
    this._node.intensity = _val;
  }

  public get castShadow(): boolean {
    return this._node.castShadow;
  }

  public set castShadow(_val: boolean) {
    this._node.castShadow = _val;
  }

  public get shadow(): LightShadow {
    return this._node.shadow;
  }
}
