import { Camera3D, Camera3DOptions, View3D } from "@pixi/3d";
import { Component3D, hasOwnRotation } from "../Component3D";
import { System } from "../Systems/System";
import { Camera3DSystem } from "../Systems/Camera3DSystem";
import { Scene3DLayer } from "../Scene3DLayer";

export interface ICamera3DComponentOptions
  extends Omit<Camera3DOptions, "parent" | "children"> {
  /**
   * Make this the view's camera as soon as the object is in a scene. Defaults to true.
   */
  active?: boolean;
}

// The camera component currently in charge of each view. Only one can be, so
// activating a second camera takes over from the first rather than fighting it.
const activeByView: WeakMap<View3D, Camera3DComponent> = new WeakMap();

/**
 * Makes the GameObject3D a camera: the view looks through it, along the object's
 * forward (+Z) axis. Move and aim the object (`position`, `lookAt`) to move the camera.
 *
 * A raw `@pixi/3d` camera looks down its own -Z. The component turns its camera node
 * half a turn so that the GameObject3D's forward is the view direction, the same axis
 * `lookAt` aims and models face. Passing your own `rotation`, `quaternion` or `angle`
 * in the options replaces that.
 *
 * `fov` is the vertical field of view in degrees (default 60); `mode: "orthographic"`
 * with `orthographicSize` gives a parallel projection.
 *
 * While no camera component is active, the scene draws from its built-in camera
 * (`scene.camera3d`), which is restored automatically when this one is deactivated,
 * destroyed, or leaves the scene.
 */
export class Camera3DComponent extends Component3D<Camera3D> {
  public static readonly id: string = "Camera3DComponent";
  protected static readonly _system: typeof System = Camera3DSystem;

  private _pendingActivation: boolean;
  private _claimedView: View3D | null = null;

  constructor(_options: ICamera3DComponentOptions = {}) {
    super();
    const { active, ...cameraOptions } = _options;
    this._node = new Camera3D(cameraOptions);
    if (!hasOwnRotation(cameraOptions)) this._node.rotation.set(0, Math.PI, 0);
    this._pendingActivation = active !== false;
  }

  public get camera(): Camera3D {
    return this._node;
  }

  /**
   * Whether the view is currently drawing from this camera
   */
  public get isActive(): boolean {
    const view = this.parent ? this.parent.view3d : null;
    return Boolean(view) && view.camera === this._node;
  }

  /**
   * Makes this the view's camera, taking over from any other camera component. If the
   * object isn't in a scene yet, it takes over as soon as it is.
   */
  public activate(): void {
    this._pendingActivation = true;
    this.sync();
  }

  /**
   * Hands the view back to the scene's built-in camera
   */
  public deactivate(): void {
    this._pendingActivation = false;
    const view = this._claimedView;
    this._claimedView = null;
    if (!view || activeByView.get(view) !== this) return;
    activeByView.delete(view);
    if (view.destroyed) return;
    const layer = Scene3DLayer.for(view);
    if (layer && view.camera === this._node) layer.restoreDefaultCamera();
  }

  /**
   * Applies a pending activation and keeps the view pointed at this camera while it is
   * the active one. Called by the system each frame.
   */
  public sync(): void {
    const view = this.parent ? this.parent.view3d : null;
    if (!view || !this._node || this._node.view3d !== view) return;
    if (this._pendingActivation) {
      this._pendingActivation = false;
      this._claimedView = view;
      activeByView.set(view, this);
    }
    if (activeByView.get(view) === this && view.camera !== this._node) {
      view.camera = this._node;
    }
  }

  public onAttach(): void {
    super.onAttach();
    this.sync();
  }

  public onDetach(): void {
    // Hand the view back first: rendering throws if its camera leaves the scene
    this.deactivate();
    super.onDetach();
  }

  public onDestroy(): void {
    this.deactivate();
    super.onDestroy();
  }
}
