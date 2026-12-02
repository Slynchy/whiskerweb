import { Container3D } from "@pixi/3d";
import { AnyComponent, Component } from "./Component";
import type { GameObject3D } from "./GameObject3D";
import { System } from "./Systems/System";
import { Node3DSystem } from "./Systems/Node3DSystem";

/**
 * Whether node options set an orientation of their own. Lights and cameras look down
 * their local -Z, so their components turn the node to face the GameObject3D's forward
 * (+Z) axis unless the caller has asked for a specific orientation.
 */
export function hasOwnRotation(options: {
  rotation?: unknown;
  quaternion?: unknown;
  angle?: unknown;
}): boolean {
  return (
    options.rotation !== undefined ||
    options.quaternion !== undefined ||
    options.angle !== undefined
  );
}

/**
 * Base class for components that attach to a `GameObject3D`.
 *
 * Most 3D components contribute one scene node (a mesh, a model, a light, ...). That node
 * is added under the parent `GameObject3D` when the component is attached, so it follows
 * the object's transform, and is destroyed with the component.
 *
 * `TNode` is the type of that node; components with no node of their own (camera
 * controllers, for example) leave it null.
 */
export abstract class Component3D<
  TNode extends Container3D = Container3D,
> extends Component<GameObject3D> {
  public static readonly id: string = "Component3D";
  protected static readonly _system: typeof System = Node3DSystem;

  protected _node: TNode | null = null;
  private _destroyed: boolean = false;

  /**
   * The scene node this component adds under its GameObject3D, if it has one
   */
  public get node(): TNode | null {
    return this._node;
  }

  /**
   * True once the component has been destroyed and released its node
   */
  public get destroyed(): boolean {
    return this._destroyed;
  }

  public onAttach(): void {
    if (this._node && this._node.parent !== this.parent) {
      this.parent.addChild(this._node);
    }
  }

  public onDetach(): void {
    if (this._node && !this._node.destroyed && this._node.parent) {
      this._node.removeFromParent();
    }
  }

  public onComponentAttached(
    _componentId: string,
    _component: AnyComponent,
  ): void {}

  /**
   * Destroys the component's node and its children. Geometry, materials and textures are
   * left alone, since they are usually shared; subclasses release the ones they own.
   */
  public onDestroy(): void {
    if (this._destroyed) return;
    this._destroyed = true;
    super.onDestroy();
    if (this._node && !this._node.destroyed) {
      this._node.destroy({ children: true });
    }
    this._node = null;
  }
}
