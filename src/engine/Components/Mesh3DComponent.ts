import { BaseMaterial3D, Geometry3D, Mesh3D, Mesh3DOptions } from "@pixi/3d";
import { Component3D } from "../Component3D";
import { getGeometry3D, TGeometry3DSpec } from "../Render3D/Primitives3D";
import { resolveMaterial3D, TMaterial3DSpec } from "../Render3D/Materials3D";

export interface IMesh3DComponentOptions
  extends Omit<Mesh3DOptions, "geometry" | "material" | "parent" | "children"> {
  /**
   * A built-in shape (`"cube"`, `{ type: "sphere", radius: 2 }`, ...) or your own
   * `Geometry3D`. Built-in shapes are shared between meshes, which lets them batch.
   * Defaults to a unit cube.
   */
  geometry?: Geometry3D | TGeometry3DSpec;
  /**
   * A material instance (shared with whoever else uses it), or a plain-object spec that
   * builds a material owned by this component. Defaults to a white PBR material.
   */
  material?: BaseMaterial3D | TMaterial3DSpec;
}

/**
 * Draws a mesh at the GameObject3D's transform.
 *
 * The remaining options are those of `Mesh3D`: `castShadow` / `receiveShadow` (both on
 * by default), `billboardMode`, `eventMode: "static"` to receive pointer events, and
 * `position` / `rotation` / `scale` as an offset from the GameObject3D.
 */
export class Mesh3DComponent extends Component3D<Mesh3D> {
  public static readonly id: string = "Mesh3DComponent";

  private _ownedMaterial: BaseMaterial3D | null = null;

  constructor(_options: IMesh3DComponentOptions = {}) {
    super();
    const { geometry, material, ...meshOptions } = _options;
    const resolved = resolveMaterial3D(material);
    if (resolved.owned) this._ownedMaterial = resolved.material;
    this._node = new Mesh3D({
      ...meshOptions,
      geometry: getGeometry3D(geometry || "cube"),
      material: resolved.material,
    });
  }

  public get mesh(): Mesh3D {
    return this._node;
  }

  public get geometry(): Geometry3D {
    return this._node.geometry;
  }

  public set geometry(_geometry: Geometry3D | TGeometry3DSpec) {
    this._node.geometry = getGeometry3D(_geometry);
  }

  public get material(): BaseMaterial3D {
    return this._node.material;
  }

  /**
   * Swaps the material. A material this component built from a spec is destroyed when
   * it is replaced; instances you passed in are left alone.
   */
  public set material(_material: BaseMaterial3D | TMaterial3DSpec) {
    const resolved = resolveMaterial3D(_material);
    const previous = this._ownedMaterial;
    this._ownedMaterial = resolved.owned ? resolved.material : null;
    this._node.material = resolved.material;
    if (previous && previous !== resolved.material && !previous.destroyed) {
      previous.destroy();
    }
  }

  public get castShadow(): boolean {
    return this._node.castShadow;
  }

  public set castShadow(_val: boolean) {
    this._node.castShadow = _val;
  }

  public get receiveShadow(): boolean {
    return this._node.receiveShadow;
  }

  public set receiveShadow(_val: boolean) {
    this._node.receiveShadow = _val;
  }

  public onDestroy(): void {
    super.onDestroy();
    // Textures are left alone: they belong to the loader and may be shared
    if (this._ownedMaterial && !this._ownedMaterial.destroyed) {
      this._ownedMaterial.destroy();
    }
    this._ownedMaterial = null;
  }
}
