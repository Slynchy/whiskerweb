import { Engine } from "./Engine";
import { GameObject } from "./GameObject";
import { HelperFunctions } from "./HelperFunctions";
import {
    ColorSource,
    Container,
    Container as DisplayObject,
    CubeTexture,
} from "pixi.js";
import {
    Camera3D,
    Container3D,
    Hemisphere,
    View3D,
} from "@pixi/3d";
import { IView3DLayerOptions, Scene3DLayer } from "./Scene3DLayer";

export class Scene {
    public stage: Container;
    private _layer3d: Scene3DLayer | null = null;

    constructor() {}

    /**
     * Adds an object to the scene. 2D objects go on the 2D stage; 3D objects
     * (`GameObject3D` or any `Container3D`) go into the scene's 3D view, which is
     * created on first use.
     */
    public addObject(obj: GameObject | DisplayObject | Container3D): void {
        if (obj instanceof Container3D) {
            this.stage3d.addChild(obj);
            return;
        }
        if (!this.stage || this.stage.destroyed) this.createStage();
        try {
            HelperFunctions.addToStage(this.stage, obj);
        } catch (err) {
            console.error(err);
        }
    }

    /**
     * @deprecated Easier to do this yourself
     * @param obj
     */
    public removeObject(obj: GameObject | Container3D): void {
        if (obj instanceof Container3D) {
            obj.removeFromParent();
            return;
        }
        obj.parent?.removeChild(obj);
    }

    public getStageChildren(): unknown[] {
        return this.stage.children;
    }

    public destroyAllObjects(): void {
        this.removeAllObjects(true);
    }

    /**
     * Removes every 2D object from the stage and every 3D object from the 3D stage.
     * The 3D view itself stays, along with its camera.
     * @param _destroy Also destroy them (and their children)
     */
    public removeAllObjects(_destroy?: boolean): void {
        const view = this.hasView3D() ? this._layer3d.view : null;
        for (let i = this.stage.children.length - 1; i >= 0; i--) {
            const child = this.stage.children[i];
            if (child === view) continue;
            this.stage.removeChild(child);
            if (_destroy) child.destroy({ children: true });
        }
        if (view) this._layer3d.clear(Boolean(_destroy));
    }

    /**
     * Called when adding the scene to the engine.
     * A scene whose stage was destroyed (its state was left earlier) gets a fresh one.
     */
    public onApply(_engine: Engine): void {
        if (!this.stage || this.stage.destroyed) this.createStage();
        _engine["getStage"]().addChild(this.stage);
    }

    /**
     * Called when removing the scene from the engine
     */
    public onDestroy(_engine: Engine): void {
        this.removeAllObjects();
    }

    public onStep(_engine: Engine): void {
        this.stage.children.forEach((e) => Scene.stepObject(e, _engine.deltaTime));
        // The 3D scene is stepped in seconds
        if (this.hasView3D()) this._layer3d.step(_engine.deltaSeconds);
    }

    /**
     * Calls `onStep(dt)` on the object, if it has one, and then on all of its descendants
     */
    public static stepObject(_obj: GameObject | DisplayObject, _dt: number): void {
        if (!(_obj instanceof Container)) return;
        // @ts-ignore
        if (_obj.onStep) {
            // @ts-ignore
            _obj.onStep(_dt);
        }
        _obj.children.forEach((e) => Scene.stepObject(e, _dt));
    }

    public getStage(): Container {
        // hope you know what you're doing.
        return this.stage;
    }

    public render(_engine: Engine): void {
        _engine.getRenderManager().getRenderer().render(this.stage);
    }

    // ---------------------------------------------------------------- 3D

    /**
     * Whether this scene has a live 3D view. Reading `view3d`, `stage3d` or `camera3d`
     * creates one, so check this first when you only want to know.
     */
    public hasView3D(): boolean {
        return Boolean(this._layer3d) && !this._layer3d.destroyed;
    }

    /**
     * Creates the scene's 3D view with specific options (environment, shadow quality,
     * tone mapping, fog, `maxResolution`, ...). They are merged over the engine config's `view3d`
     * defaults. Call it before anything else touches the 3D view; once the view exists,
     * set properties on `scene.view3d` instead.
     */
    public createView3D(_options?: IView3DLayerOptions): View3D {
        if (this.hasView3D()) {
            console.warn(
                "Scene already has a View3D; set properties on scene.view3d instead"
            );
            return this._layer3d.view;
        }
        if (!this.stage || this.stage.destroyed) this.createStage();
        const layer = (this._layer3d = new Scene3DLayer({
            ...ENGINE.getView3DDefaults(),
            ..._options,
        }));
        if (ENGINE.getDefaultCameraType() === "orthographic" && !_options?.camera) {
            layer.view.camera.mode = "orthographic";
        }
        // Index 0: the 3D view draws first, so 2D objects (HUD, menus) draw over it
        // and receive pointer events before it
        this.stage.addChildAt(layer.view, 0);
        return layer.view;
    }

    /**
     * The Pixi display object rendering this scene's 3D content, created on first use.
     * It is a child of the 2D stage, so it can be reordered, masked and filtered like
     * any other 2D object.
     */
    public get view3d(): View3D {
        return this.layer3d.view;
    }

    /**
     * The root for this scene's 3D objects (the 3D counterpart of `stage`)
     */
    public get stage3d(): Container3D {
        return this.layer3d.content;
    }

    /**
     * The camera the 3D view currently draws from
     */
    public get camera3d(): Camera3D {
        return this.layer3d.view.camera;
    }

    /**
     * The scene's 3D bookkeeping (view, content root, default camera), created on
     * first use
     */
    public get layer3d(): Scene3DLayer {
        if (!this.hasView3D()) this.createView3D();
        return this._layer3d;
    }

    /**
     * Sets what lights the 3D scene from all directions, and optionally draws it as the
     * sky. Accepts the key of a loaded `.hdr` / `.cubemap` asset, a `CubeTexture`, or a
     * `{ skyColor, groundColor, intensity }` hemisphere.
     *
     * Switching between a cube map, a hemisphere and null recompiles every material, so
     * set it once when the scene starts rather than per frame.
     * @param _environment Asset key, cube texture, hemisphere, or null for none
     * @param _background true to also draw the environment behind the scene, or a
     * separate background (colour, cube texture, hemisphere)
     */
    public setEnvironment3D(
        _environment: string | CubeTexture | Hemisphere | null,
        _background?: boolean | CubeTexture | Hemisphere | ColorSource | null,
    ): void {
        const view = this.view3d;
        const environment =
            typeof _environment === "string"
                ? ENGINE.getEnvironment(_environment)
                : _environment;
        view.environment = environment;
        if (_background === true) {
            view.background = environment;
        } else if (_background !== undefined && _background !== false) {
            view.background = _background;
        }
    }

    /**
     * Destroys the 3D view and everything in it. The next 3D access creates a new one.
     */
    public destroyView3D(): void {
        if (this._layer3d) this._layer3d.destroy();
        this._layer3d = null;
    }

    private createStage(): void {
        this.stage = new Container();
    }
}
