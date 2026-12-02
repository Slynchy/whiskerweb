import {
  BaseMaterial3D,
  BatchedMesh3D,
  BatchedMesh3DOptions,
  Geometry3D,
  Matrix4,
  PointData3D,
  Quaternion,
  RenderPassBit,
} from "@pixi/3d";
import { Component3D } from "../Component3D";
import { getGeometry3D, TGeometry3DSpec } from "../Render3D/Primitives3D";
import { resolveMaterial3D, TMaterial3DSpec } from "../Render3D/Materials3D";

export interface IBatchedMesh3DComponentOptions
  extends Omit<BatchedMesh3DOptions, "parent" | "children"> {
  /**
   * Geometry given to every slot up front. Leave out to fill slots yourself with
   * `setSlot`.
   */
  geometry?: Geometry3D | TGeometry3DSpec;
  /**
   * Material given to every slot up front (used together with `geometry`)
   */
  material?: BaseMaterial3D | TMaterial3DSpec;
  /**
   * Whether slots filled up front cast shadows. Defaults to true.
   */
  castShadow?: boolean;
  /**
   * Whether slots filled up front start visible. Defaults to false, so the batch works
   * as a pool: show a slot when you place it with `setTransformAt`.
   */
  startVisible?: boolean;
}

const ONE: PointData3D = { x: 1, y: 1, z: 1 };

/**
 * Draws up to `size` copies of geometry from a single scene node, in as little as one
 * draw call: the tool for thousands of trees, bullets, tiles or crowd members, where a
 * GameObject3D per copy would be too heavy.
 *
 * Copies ("slots") are addressed by index and positioned with a matrix relative to the
 * GameObject3D, so moving the object moves them all for free. The slot count is fixed
 * at construction; hide the spares.
 *
 * The batch doesn't frustum-cull unless you pass `cull: "gpu"` or `"cpu"`, which is
 * worth it once the copies spread well beyond the screen.
 */
export class BatchedMesh3DComponent extends Component3D<BatchedMesh3D> {
  public static readonly id: string = "BatchedMesh3DComponent";

  private _ownedMaterial: BaseMaterial3D | null = null;
  // Scratch objects reused by setTransformAt, so placing slots allocates nothing
  private readonly _matrix: Matrix4 = new Matrix4();
  private readonly _quaternion: Quaternion = new Quaternion();
  private readonly _scale: PointData3D = { x: 1, y: 1, z: 1 };

  constructor(_options: IBatchedMesh3DComponentOptions) {
    super();
    const { geometry, material, castShadow, startVisible, ...batchOptions } =
      _options;
    this._node = new BatchedMesh3D(batchOptions);
    if (geometry !== undefined) {
      const resolved = resolveMaterial3D(material);
      if (resolved.owned) this._ownedMaterial = resolved.material;
      const sharedGeometry = getGeometry3D(geometry);
      const passes = BatchedMesh3DComponent.passesFor(
        resolved.material,
        castShadow !== false,
      );
      for (let i = 0; i < this._node.size; i++) {
        this._node.setGeometryAt(i, sharedGeometry);
        this._node.setMaterialAt(i, resolved.material);
        this._node.setPassesAt(i, passes);
        if (!startVisible) this._node.setVisibleAt(i, false);
      }
    }
  }

  /**
   * The render passes a slot must be put in for its material to draw correctly. Slots
   * (unlike meshes) don't work this out from their material.
   */
  public static passesFor(
    _material: BaseMaterial3D,
    _castShadow: boolean = true,
  ): number {
    const base =
      _material.alphaMode === "blend"
        ? RenderPassBit.TRANSPARENT
        : RenderPassBit.OPAQUE;
    // eslint-disable-next-line no-bitwise
    return _castShadow ? base | RenderPassBit.SHADOW : base;
  }

  public get batch(): BatchedMesh3D {
    return this._node;
  }

  /**
   * Number of slots
   */
  public get size(): number {
    return this._node.size;
  }

  /**
   * Gives one slot its own geometry and material (slots in a batch can differ)
   */
  public setSlot(
    _index: number,
    _geometry: Geometry3D | TGeometry3DSpec,
    _material: BaseMaterial3D,
    _castShadow: boolean = true,
  ): void {
    this._node.setGeometryAt(_index, getGeometry3D(_geometry));
    this._node.setMaterialAt(_index, _material);
    this._node.setPassesAt(
      _index,
      BatchedMesh3DComponent.passesFor(_material, _castShadow),
    );
  }

  /**
   * Places a slot and shows it
   * @param _index Slot index
   * @param _position Position relative to the GameObject3D
   * @param _rotation Euler rotation in radians (optional)
   * @param _scale Uniform scale, or a scale per axis (optional)
   */
  public setTransformAt(
    _index: number,
    _position: PointData3D,
    _rotation?: PointData3D,
    _scale?: number | PointData3D,
  ): void {
    if (_rotation) this._quaternion.setFromEuler(_rotation);
    else this._quaternion.identity();
    let scale: PointData3D = ONE;
    if (typeof _scale === "number") {
      scale = this._scale;
      scale.x = scale.y = scale.z = _scale;
    } else if (_scale) {
      scale = _scale;
    }
    this._matrix.compose(_position, this._quaternion, scale);
    this._node.setMatrixAt(_index, this._matrix);
    if (!this._node.getVisibleAt(_index)) this._node.setVisibleAt(_index, true);
  }

  public setMatrixAt(_index: number, _matrix: Matrix4): void {
    this._node.setMatrixAt(_index, _matrix);
  }

  public setVisibleAt(_index: number, _visible: boolean): void {
    this._node.setVisibleAt(_index, _visible);
  }

  public getVisibleAt(_index: number): boolean {
    return this._node.getVisibleAt(_index);
  }

  /**
   * Finds a hidden slot to reuse (for spawning from a pool)
   * @returns The slot index, or -1 when every slot is in use
   */
  public findFreeSlot(): number {
    for (let i = 0; i < this._node.size; i++) {
      if (!this._node.getVisibleAt(i)) return i;
    }
    return -1;
  }

  public onDestroy(): void {
    super.onDestroy();
    if (this._ownedMaterial && !this._ownedMaterial.destroyed) {
      this._ownedMaterial.destroy();
    }
    this._ownedMaterial = null;
  }
}
