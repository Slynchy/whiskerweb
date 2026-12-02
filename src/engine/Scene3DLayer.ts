import { Camera3D, Container3D, View3D, View3DOptions } from "@pixi/3d";

interface ISteppable {
  onStep?: (_dt: number) => void;
  stepChildren?: boolean;
}

const layersByView: WeakMap<View3D, Scene3DLayer> = new WeakMap();

/**
 * The 3D half of a `Scene`: one `View3D` (a Pixi display object that renders a 3D scene
 * into its rectangle) plus the bookkeeping whiskerweb needs around it.
 *
 * Scenes create this lazily, so a 2D-only scene never allocates a 3D view.
 */
export class Scene3DLayer {
  /**
   * The Pixi display object that renders the 3D scene; it sits on the scene's 2D stage
   */
  public readonly view: View3D;

  /**
   * Where scene content goes. It is a child of `view.root` rather than the root itself,
   * because the root also holds the camera and must never be cleared or hidden.
   */
  public readonly content: Container3D;

  /**
   * The camera the view was created with; restored when a camera component goes away
   */
  public readonly defaultCamera: Camera3D;

  private _destroyed: boolean = false;
  // Reused between frames so stepping allocates nothing
  private readonly _stepStack: Container3D[] = [];

  constructor(options?: View3DOptions) {
    this.view = new View3D({
      autoResize: true,
      label: "View3D",
      ...options,
    });
    this.defaultCamera = this.view.camera;
    this.content = new Container3D({ label: "Stage3D" });
    this.view.root.addChild(this.content);
    layersByView.set(this.view, this);
    this.view.once("destroyed", () => {
      this._destroyed = true;
      this._stepStack.length = 0;
    });
  }

  /**
   * Finds the layer that owns a view, e.g. from `gameObject3D.view3d`
   */
  public static for(view: View3D | null | undefined): Scene3DLayer | null {
    return (view && layersByView.get(view)) || null;
  }

  public get destroyed(): boolean {
    return this._destroyed || this.view.destroyed;
  }

  /**
   * Makes the view draw from its original camera again
   */
  public restoreDefaultCamera(): void {
    if (this.destroyed || this.defaultCamera.destroyed) return;
    if (this.view.camera !== this.defaultCamera) {
      this.view.camera = this.defaultCamera;
    }
  }

  /**
   * Calls `onStep` on every object in the 3D scene that has one (every `GameObject3D`).
   * Iterative and allocation-free; objects added or destroyed mid-step are handled.
   */
  public step(_dt: number): void {
    if (this.destroyed) return;
    const stack = this._stepStack;
    stack.length = 0;
    stack.push(this.view.root);
    while (stack.length > 0) {
      const node = stack.pop();
      if (node.destroyed) continue;
      const steppable = node as ISteppable;
      if (steppable.onStep) {
        steppable.onStep(_dt);
        if (node.destroyed) continue;
      }
      if (steppable.stepChildren === false) continue;
      const children = node.children;
      for (let i = children.length - 1; i >= 0; i--) {
        stack.push(children[i]);
      }
    }
    // Rendering throws if the view's camera has left the scene (its object was removed
    // or destroyed), so fall back to the built-in camera before this frame is drawn
    const camera = this.view.camera;
    if (
      camera !== this.defaultCamera &&
      (camera.destroyed || camera.view3d !== this.view)
    ) {
      this.restoreDefaultCamera();
    }
  }

  /**
   * Removes (and by default destroys) everything under `content`, keeping the view,
   * camera and lights added directly to `view.root`
   */
  public clear(_destroy: boolean = true): void {
    if (this.destroyed) return;
    const removed = this.content.removeChildren();
    if (_destroy) {
      for (const node of removed) node.destroy({ children: true });
    }
  }

  public destroy(): void {
    if (this.destroyed) return;
    this.view.removeFromParent();
    this.view.destroy({ children: true });
  }
}
