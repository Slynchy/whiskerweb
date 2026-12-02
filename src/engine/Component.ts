import { GameObject } from "./GameObject";
import { System } from "./Systems/System";
import { ENGINE_DEBUG_MODE } from "./Constants/Constants";

/**
 * Base class for all components.
 *
 * `TParent` is the type of object the component attaches to. It defaults to the 2D
 * `GameObject`; 3D components extend `Component3D`, which sets it to `GameObject3D`.
 * A component that works on either kind of object can be declared as `Component<any>`.
 */
export abstract class Component<TParent = GameObject> {

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    public static instances: Array<Component<any>> = [];
    public static readonly id: string = "component";
    protected _parent: TParent;
    protected static readonly _system: typeof System;

    constructor() {
        Component.instances.push(this);
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    public static findInstances<T extends Component<any>>(_searchFunc: (e: T) => boolean): T[] {
        return Component.instances.filter(_searchFunc) as T[];
    }

    public get parent(): TParent {
        return this._parent;
    }

    public set parent(_parent: TParent) {
        if(ENGINE_DEBUG_MODE) {
            console.log("Parenting %s to %o", (this.constructor as typeof Component).id, _parent);
        }
        this._parent = _parent;
    }

    public getSystem(): typeof System {
        return (this.constructor as typeof Component)._system;
    }

    public onDestroy(): void {
        const ind = Component.instances.indexOf(this, 0);
        if(ind === -1) {
            throw new Error("Component exists without an instance!");
        }
        Component.instances.splice(ind, 1);
    }

    public abstract onAttach(): void;

    public abstract onDetach(): void;

    /**
     * Called when a component is added to the parent
     */
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    public abstract onComponentAttached(_componentId: string, _component: Component<any>): void;
}

/**
 * A component attached to any kind of object (2D or 3D)
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyComponent = Component<any>;
