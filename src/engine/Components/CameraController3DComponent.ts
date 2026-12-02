import { View3D } from "@pixi/3d";
import {
  FPSCamera,
  FPSCameraOptions,
  OrbitCamera,
  OrbitCameraOptions,
} from "@pixi/3d/extras";
import { Ticker } from "pixi.js";
import { Component3D } from "../Component3D";
import { System } from "../Systems/System";
import { CameraController3DSystem } from "../Systems/CameraController3DSystem";

interface ICameraController {
  enabled: boolean;
  update(ticker?: Ticker): boolean;
  destroy(): void;
}

/**
 * Base for components that drive the view's camera from user input.
 *
 * A controller needs the view it controls, so it is built the first time its
 * GameObject3D is stepped inside a scene, and rebuilt if the object moves to another
 * view. It is updated from the engine's ticker, after earlier objects in the scene have
 * stepped, so a camera that follows something never lags a frame behind it.
 *
 * Use one controller per view: each rewrites the camera's position and rotation on
 * every update.
 */
export abstract class CameraController3DComponent<
  TController extends ICameraController,
> extends Component3D {
  protected static readonly _system: typeof System = CameraController3DSystem;

  private _controller: TController | null = null;
  private _view: View3D | null = null;
  private _enabled: boolean = true;

  protected abstract createController(_view: View3D): TController;

  /**
   * The underlying controller; null until the object has been stepped in a scene
   */
  public get controller(): TController | null {
    return this._controller;
  }

  /**
   * Whether the controller responds to input
   */
  public get enabled(): boolean {
    return this._enabled;
  }

  public set enabled(_val: boolean) {
    this._enabled = _val;
    if (this._controller) this._controller.enabled = _val;
  }

  /**
   * Builds the controller for the view the object is in, and steps it. Called by the
   * system each frame.
   */
  public update(_ticker: Ticker): void {
    const view = this.parent ? this.parent.view3d : null;
    if (view !== this._view) {
      this.disposeController();
      this._view = view;
      if (view) {
        this._controller = this.createController(view);
        this._controller.enabled = this._enabled;
      }
    }
    if (this._controller) this._controller.update(_ticker);
  }

  private disposeController(): void {
    if (this._controller) this._controller.destroy();
    this._controller = null;
    this._view = null;
  }

  public onDetach(): void {
    this.disposeController();
    super.onDetach();
  }

  public onDestroy(): void {
    this.disposeController();
    super.onDestroy();
  }
}

export type TOrbitCameraComponentOptions = Omit<
  OrbitCameraOptions,
  "view" | "autoUpdate"
>;

/**
 * Lets the user orbit, pan and zoom the view's camera around a `target` point with the
 * mouse or touch. The orbit starts from wherever the camera is when the scene first
 * steps, so position `scene.camera3d` before then.
 */
export class OrbitCameraComponent extends CameraController3DComponent<OrbitCamera> {
  public static readonly id: string = "OrbitCameraComponent";

  private readonly _options: TOrbitCameraComponentOptions;

  constructor(_options: TOrbitCameraComponentOptions = {}) {
    super();
    this._options = _options;
  }

  protected createController(_view: View3D): OrbitCamera {
    return new OrbitCamera({
      ...this._options,
      view: _view,
      autoUpdate: false,
    });
  }
}

export type TFPSCameraComponentOptions = Omit<
  FPSCameraOptions,
  "view" | "autoUpdate"
>;

/**
 * First-person camera: mouse (or touch drag) looks around, WASD / arrow keys move.
 * Walking follows the pitch, so re-pin `scene.camera3d.position.y` after stepping if the
 * player should stay on the ground.
 */
export class FPSCameraComponent extends CameraController3DComponent<FPSCamera> {
  public static readonly id: string = "FPSCameraComponent";

  private readonly _options: TFPSCameraComponentOptions;

  constructor(_options: TFPSCameraComponentOptions = {}) {
    super();
    this._options = _options;
  }

  protected createController(_view: View3D): FPSCamera {
    return new FPSCamera({
      ...this._options,
      view: _view,
      autoUpdate: false,
    });
  }
}
