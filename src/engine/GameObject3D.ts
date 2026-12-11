import { Container3D, Container3DOptions, Destroy3DOptions } from "@pixi/3d";
import { Component } from "./Component";
import type { Component3D } from "./Component3D";
import { InteractionEvent } from "./Types/InteractionEvent";
import { HelperFunctions } from "./HelperFunctions";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type BasicClass = new (...args: any) => any;

/**
 * Set to true to see console logs when objects change state
 */
const LOG_ACTIVITY_CHANGE = false;

export interface IGameObject3DOptions extends Container3DOptions {
  /**
   * Components to add once the object is constructed
   */
  components?: Component3D[];
}

/**
 * The 3D counterpart of `GameObject`: a `Container3D` scene node that components can be
 * added to. It has a full 3D transform (`position`, `rotation`, `quaternion`, `scale`,
 * `lookAt`), and is stepped every frame while it sits in the active scene's 3D view.
 *
 * Add it to a scene with `scene.addObject(obj)`, or parent it under another 3D node.
 */
export class GameObject3D extends Container3D {
  /**
   * When false, the scene does not look for steppable objects below this one, which
   * saves a traversal over large static subtrees. This object itself is still stepped.
   */
  public stepChildren: boolean = true;

  protected _active: boolean = true;
  private components: Component3D[] = [];
  private _onDestroy: { [key: string]: Function } = {};
  private _queuedForDestruction: boolean = false;
  private _onAddComponent: { [key: string]: Function } = {};
  private _onRemoveComponent: { [key: string]: Function } = {};

  /**
   * @param labelOrOptions A label, or `Container3D` options (position, rotation, scale,
   * parent, ...) plus an optional `components` list
   * @param components Components to add once the object is constructed
   */
  constructor(
    labelOrOptions?: string | IGameObject3DOptions,
    components?: Component3D[],
  ) {
    super(GameObject3D.resolveOptions(labelOrOptions));
    if (this.label === null || this.label === undefined) {
      this.label = "GameObject3D";
    }
    const fromOptions =
      typeof labelOrOptions === "object" && labelOrOptions
        ? labelOrOptions.components
        : undefined;
    (fromOptions || []).concat(components || []).forEach((e) => {
      this.addComponent(e);
    });
  }

  private static resolveOptions(
    labelOrOptions?: string | IGameObject3DOptions,
  ): Container3DOptions {
    if (typeof labelOrOptions === "string") {
      return { label: labelOrOptions };
    }
    if (!labelOrOptions) return {};
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { components, ...containerOptions } = labelOrOptions;
    return containerOptions;
  }

  /**
   * Gets the active flag, or sets it when a value is passed. Inactive objects skip their
   * components' step; visibility is not affected (use `visible` for that).
   */
  public isActive(_val?: boolean, _recursive?: boolean): boolean {
    if (typeof _val === "boolean") {
      if (LOG_ACTIVITY_CHANGE) {
        if (_val !== this._active) {
          console.log(
            `Setting %s to ${_val ? "active" : "inactive"}`,
            this.label,
          );
        }
      }
      if (_recursive) {
        this.children.forEach((e) => {
          if (e instanceof GameObject3D) e.isActive(_val, _recursive);
        });
      }
      return (this._active = _val);
    } else {
      return this._active;
    }
  }

  public getComponents(): Component3D[] {
    return [...this.components];
  }

  /** Takes a component out of `Component.instances`, the list of attached components */
  private static forgetInstance(_component: Component3D): void {
    const index = Component.instances.indexOf(_component);
    if (index !== -1) Component.instances.splice(index, 1);
  }

  public addComponent(_component: Component3D): void {
    if (this.hasComponent(_component)) {
      throw new Error(
        "Cannot have multiple of the same component on a single GameObject3D!",
      );
    }
    this.components.push(_component);
    Component.instances.push(_component);
    _component.parent = this;
    _component.getSystem().onAwake(_component);
    _component.onAttach();
    for (let i = 0; i < this.components.length - 1; i++) {
      this.components[i].onComponentAttached(
        (_component.constructor as typeof Component).id,
        _component,
      );
    }
    this.fireEvent("_onAddComponent", _component);
  }

  public removeComponent<T extends BasicClass>(
    _component: T | Component3D,
  ): void {
    for (let i = 0; i < this.components.length; i++) {
      const current = this.components[i];
      if (current === _component || current.constructor === _component) {
        current.onDetach();
        this.components.splice(i, 1);
        GameObject3D.forgetInstance(current);
        this.fireEvent("_onRemoveComponent", current);
        return;
      }
    }
    throw new Error(
      "Could not remove component from GameObject3D; doesn't exist!",
    );
  }

  public removeAllComponents(): void {
    // Copy first: removeComponent mutates the list
    this.components.slice().forEach((e) => this.removeComponent(e));
  }

  /**
   * Fires with the component that was added
   */
  public onAddComponent(): InteractionEvent<Function> {
    return HelperFunctions.createInteractionEvent(this, "_onAddComponent");
  }

  /**
   * Fires with the component that was removed
   */
  public onRemoveComponent(): InteractionEvent<Function> {
    return HelperFunctions.createInteractionEvent(this, "_onRemoveComponent");
  }

  public isQueuedForDestruction(): boolean {
    return this._queuedForDestruction;
  }

  public onDestroy(): InteractionEvent<Function> {
    return HelperFunctions.createInteractionEvent(this, "_onDestroy");
  }

  /**
   * Whether a component of the same class (or of the given class) is attached
   */
  public hasComponent<T extends BasicClass>(
    _component: T | Component3D,
  ): boolean {
    const id =
      _component instanceof Component
        ? (_component.constructor as typeof Component).id
        : (_component as unknown as typeof Component).id;
    return this.components.some(
      (e) => (e.constructor as typeof Component).id === id,
    );
  }

  public debug_GetListOfComponents(): string {
    return (
      "[" +
      this.components
        .map((e) => (e.constructor as typeof Component).id + ",")
        .join("") +
      "]"
    );
  }

  public getComponent<T extends BasicClass>(
    _component: T,
  ): InstanceType<T> | null {
    for (const c of this.components) {
      if (c.constructor === _component) return c as InstanceType<T>;
    }
    return null;
  }

  /**
   * Destroys the object, its components and (unlike a plain `Container3D`) its children
   * by default; pass `{ children: false }` to keep the children alive but detached.
   * Geometry, materials and textures are kept unless the matching flags are set.
   */
  public destroy(options?: Destroy3DOptions): void {
    if (this.destroyed || this._queuedForDestruction) return;
    this._queuedForDestruction = true;
    const onDestroy = this._onDestroy;
    this._onDestroy = {};
    for (const onDestroyId in onDestroy) {
      if (
        Object.prototype.hasOwnProperty.call(onDestroy, onDestroyId) &&
        onDestroy[onDestroyId]
      ) {
        onDestroy[onDestroyId]();
      }
    }
    const components = this.components;
    this.components = [];
    for (const comp of components) {
      GameObject3D.forgetInstance(comp);
      comp.getSystem().destroy(comp);
    }
    this._onAddComponent = {};
    this._onRemoveComponent = {};
    super.destroy(GameObject3D.resolveDestroyOptions(options));
  }

  private static resolveDestroyOptions(
    options?: Destroy3DOptions,
  ): Destroy3DOptions {
    if (options === undefined || options === null) return { children: true };
    if (typeof options === "boolean") return options;
    return options.children === undefined
      ? { ...options, children: true }
      : options;
  }

  /**
   * Called once a frame while the object is in a scene; steps its components' systems.
   * Override it for per-frame logic (and call `super.onStep(_dt)`).
   * @param _dt Seconds since the last frame. (2D `GameObject`s are handed the frame's
   * length in 60ths of a second instead: see `Engine.deltaTime`.)
   */
  public onStep(_dt: number): void {
    if (!this._active) return;
    const components = this.components;
    for (let i = 0; i < components.length; i++) {
      const component = components[i];
      // A component can be removed by an earlier one during this step
      if (component) component.getSystem().onStep(_dt, component);
    }
  }

  private fireEvent(key: string, component: Component3D): void {
    // @ts-ignore
    const handlers = this[key] as { [key: string]: Function };
    for (const ev in handlers) {
      if (handlers[ev]) handlers[ev](component);
    }
  }
}
