import { StateManager } from "./StateManager";
import { State } from "./State";
import {
  Container,
  Spritesheet,
  Texture as PIXITexture,
  Ticker as PIXITicker,
  SCALE_MODE,
  TextureStyle,
  loadTextures,
  WebGLRenderer,
  Texture,
  CubeTexture,
} from "pixi.js";
// Importing @pixi/3d registers its render pipes and its glTF / HDR / cubemap asset
// parsers with Pixi, which has to happen before the renderer is created
import { Scene3DSource, setDracoDecoderPath } from "@pixi/3d";
import { RenderManager } from "./RenderManager";
import { IView3DLayerOptions } from "./Scene3DLayer";
import { PIXILoader } from "./Loaders/PIXILoader";
import {
  resolveWhiskerConfig,
  TResolvedWhiskerConfig,
  TWhiskerConfig,
} from "../config/whiskerConfig";
import {
  ENGINE_DEBUG_MODE,
  LOADTIME_DEBUG_MODE,
} from "./Constants/Constants";
import { __WWVERSION } from "./Constants/Version";
import { ENGINE_ERROR } from "./ErrorCodes/EngineErrorCodes";
import { Group, Tween } from "@tweenjs/tween.js";
import { tweenGroup, updateTweens } from "./TweenGroup";
import { PlatformSDK } from "./PlatformSDKs/PlatformSDK";
import { DummySDK } from "./PlatformSDKs/DummySDK";
import { SaveHandler } from "./Savers/SaveHandler";
import { LocalStorageSaver } from "./Savers/LocalStorageSaver";
import { Saver } from "./Savers/Saver";
import { AnalyticsHandler } from "./Analytics/AnalyticsHandler";
import { BaseAnalytics } from "./Analytics/BaseAnalytics";
import { LoadtimeMeasurer } from "./Debug/LoadtimeMeasurer";
import { GameObject } from "./GameObject";
import { HelperFunctions } from "./HelperFunctions";
import { PlayerDataSingleton } from "./PlayerDataSingleton";
import { LoaderType } from "./Loaders/LoaderType";
import { IAssetDescriptor } from "./Loaders/AssetDescriptor";
import {
  IEmbeddedAsset,
  isEmbeddedAsset,
  parserForEmbeddedAsset,
  resolveEmbeddedFile,
} from "./Loaders/EmbeddedAsset";
import isMobile from "is-mobile";
import { JSONLoader } from "./Loaders/JSONLoader";
import { WASMLoader } from "./Loaders/WASMLoader";
import { LogoAscii } from "../config/ascii";
import { Scene } from "./Scene";
import InputManager from "./InputManager";
import { RenderStats } from "./Debug/RenderStats";
// eslint-disable-next-line @typescript-eslint/no-require-imports
const Stats = require("stats.js");

/**
 * How a texture is read: see `Engine.getTexture`
 */
export interface ITextureSampling {
  wrap?: "clamp-to-edge" | "repeat" | "mirror-repeat";
  filter?: "linear" | "nearest";
}

declare global {
  const ENGINE: Engine;
  // const _PAGE_START_TIME: number;
}

type TAutoResize = "either" | "width" | "height" | "none";

export class Engine {
  // CONST PROPS
  private readonly ticker: PIXITicker;
  private readonly stateManager: StateManager;
  private readonly loader: PIXILoader;
  private readonly jsonLoader: JSONLoader;
  private readonly wasmLoader: WASMLoader;
  private readonly renderManager: RenderManager;
  private readonly stage: Container;
  private readonly inputManager: InputManager;
  private saveHandler: SaveHandler;
  private analyticsHandler: AnalyticsHandler;
  private platformSdk: PlatformSDK;

  // DEBUG
  // @ts-ignore
  private fpsDisplay: Stats;
  private _renderStats: RenderStats | null = null;
  private readonly loadtimeMeasurer: LoadtimeMeasurer;

  // RUNTIME PROPS
  /**
   * If true, pauses tickers/rendering when window loses focus
   */
  public pauseOnFocusLoss: boolean = false;
  /**
   * Whether to auto-resize the renderer when the window changes size, and how
   */
  public autoResize: TAutoResize;
  /**
   * The loading screen object to instantiate when loading states
   */
  public loadingScreenObject: GameObject | null = null;
  private dt: number = 1;
  private _scaleFactor: number = 1;
  private _pauseRendering: boolean = false;
  private _onErrorFunctions: Array<typeof window.onerror> = [];
  private _onPromiseRejectionFunctions: Array<
    (ev: PromiseRejectionEvent) => void
  > = [];
  private _loadAssetsPromise: Promise<void>;
  private _adjustHeightForBannerAd: boolean = false;
  private _view3dDefaults: IView3DLayerOptions = {};
  private _maxDevicePixelRatio: number = Infinity;
  private _resolution: number | "auto" = "auto";
  private _defaultCameraType: "perspective" | "orthographic" = "perspective";
  private _pausedTweens: Tween[] = [];
  private _paused: boolean = false;
  private _config: TResolvedWhiskerConfig = resolveWhiskerConfig();

  constructor() {
    if ((window as unknown as { ENGINE: Engine }).ENGINE)
      throw new Error(ENGINE_ERROR.MULTIPLE_INSTANCE);

    if (LOADTIME_DEBUG_MODE) {
      this.loadtimeMeasurer = new LoadtimeMeasurer();
    }

    this.stage = new Container();
    // this.stage.sortableChildren = true;
    this.ticker = new PIXITicker();
    this.stateManager = new StateManager(this);
    this.renderManager = new RenderManager(this);
    this.inputManager = new InputManager();

    this.loader = new PIXILoader();
    this.jsonLoader = new JSONLoader();
    this.wasmLoader = new WASMLoader();

    this.getTicker().add(this.mainLoop);

    // @ts-ignore
    window.ENGINE = this;
  }

  public getRenderManager(): RenderManager {
    return this.renderManager;
  }

  public hasJSON(key: string): boolean {
    return this.jsonLoader.isAssetLoaded(key);
  }

  public getJSON<T extends object>(key: string): T {
    return this.jsonLoader.get(key);
  }

  public getTicker(): PIXITicker {
    return this.ticker;
  }

  public getStage(): Container {
    return this.stage;
  }

  public get scaleFactor(): number {
    return this._scaleFactor;
  }

  public get platformSDK(): PlatformSDK {
    return this.platformSdk;
  }

  public getInputManager(): InputManager {
    return this.inputManager;
  }

  public getSaveHandler(): SaveHandler {
    return this.saveHandler;
  }

  public get renderingPaused(): boolean {
    return this._pauseRendering;
  }

  public set renderingPaused(val: boolean) {
    this._pauseRendering = val;
  }

  /**
   * The last frame's length in 60ths of a second: 1 at 60 fps, 2 at 30 fps. This is
   * what 2D `GameObject.onStep` and 2D systems are handed. For seconds use
   * `deltaSeconds`, which is what the 3D scene's objects and systems are handed.
   */
  get deltaTime(): number {
    return this.dt;
  }

  /** The last frame's length in seconds */
  get deltaSeconds(): number {
    return this.ticker.deltaMS / 1000;
  }

  /**
   * The render statistics overlay (draw calls, triangles, texture uploads, frame time),
   * or null unless `showRenderStats` is set in the config. `renderStats.sample` is the
   * latest reading.
   */
  get renderStats(): RenderStats | null {
    return this._renderStats;
  }

  set deltaTime(dt: number) {
    this.dt = dt;
  }

  /**
   * @deprecated Shouldn't use
   * @private
   */
  private _getPlayerDataSingleton(): typeof PlayerDataSingleton {
    if (ENGINE_DEBUG_MODE) {
      return PlayerDataSingleton;
    } else {
      return null;
    }
  }

  /**
   * @returns True if the asset is loaded, false if it's not
   * @param _key
   */
  public isPIXIAssetLoaded(_key: string): boolean {
    return this.loader.isAssetLoaded(_key) || false;
  }

  /**
   * Initializes the analytics handler
   */
  public initializeAnalytics(): void {
    this.analyticsHandler.initialize();
  }

  /**
   * Get a loaded WASM module from cache
   */
  public getWASM<T>(_key: string): T | null {
    return this.wasmLoader.get(_key) || null;
  }

  /**
   * Get a loaded PIXI texture from cache
   * @param _key
   * @param _sampling How the texture is to be read: `wrap` for what lies beyond its
   * edges ("clamp-to-edge", "repeat" or "mirror-repeat") and `filter` for how it is
   * scaled ("linear" or "nearest"). Whatever is left out stays as it is. This belongs to
   * the texture, not to the caller: everything drawing the same texture is affected.
   * @returns The texture, or `Texture.EMPTY` (with a warning) if it isn't loaded
   */
  public getTexture(_key: string, _sampling?: ITextureSampling): PIXITexture {
    const asset: unknown = this.loader.get(_key);
    if (asset instanceof Texture) {
      if (_sampling) {
        const style = asset.source.style;
        if (_sampling.wrap) style.addressMode = _sampling.wrap;
        if (_sampling.filter) style.scaleMode = _sampling.filter;
        style.update();
      }
      return asset;
    }
    console.warn(
      asset ? "%s is not a texture (is it a spritesheet?)" : "Failed to find texture %s",
      _key,
    );
    return Texture.EMPTY;
  }

  /**
   * Get a loaded glTF model from cache. The returned `Scene3DSource` is a shared
   * template: build as many `Model3D`s (or `Model3DComponent`s) from it as you like,
   * and they all share its geometry, materials and textures.
   * @param _key
   * @returns The model source, or null (with a warning) if it isn't loaded
   */
  public getModel(_key: string): Scene3DSource | null {
    const asset = this.loader.get<unknown>(_key);
    if (asset instanceof Scene3DSource) return asset;
    console.warn("Failed to find model %s", _key);
    return null;
  }

  /**
   * @returns True if a glTF model is loaded under the key
   */
  public hasModel(_key: string): boolean {
    return this.loader.get<unknown>(_key) instanceof Scene3DSource;
  }

  /**
   * Get a loaded 3D environment (an `.hdr` panorama or `.cubemap`) from cache, for
   * `view3d.environment` / `view3d.background` or `scene.setEnvironment3D`
   * @param _key
   * @returns The cube texture, or null (with a warning) if it isn't loaded
   */
  public getEnvironment(_key: string): CubeTexture | null {
    const asset = this.loader.get<unknown>(_key);
    if (asset instanceof CubeTexture) return asset;
    console.warn("Failed to find environment %s", _key);
    return null;
  }

  /**
   * Unloads an asset loaded through Pixi (texture, model, environment) and destroys it,
   * freeing its GPU memory. Unlike `unloadPIXIResource`, which only forgets the key,
   * this breaks anything still using the asset, so remove those objects first.
   * @param _key
   */
  public unloadAndDestroyAsset(_key: string): Promise<void> {
    return this.loader.unloadAndDestroy(_key);
  }

  /**
   * The engine config's defaults for each scene's 3D view
   */
  public getView3DDefaults(): IView3DLayerOptions {
    return this._view3dDefaults;
  }

  /**
   * The canvas resolution setting: "auto" (follow the screen's `devicePixelRatio`, up
   * to `maxDevicePixelRatio`) or a fixed number. For the value actually in use, see
   * `getTargetResolution()`.
   */
  public get resolution(): number | "auto" {
    return this._resolution;
  }

  /**
   * Changes the canvas resolution and applies it straight away, e.g. from a graphics
   * settings menu. The canvas keeps its size; only its sharpness (and cost) changes.
   * @param _val A multiple of the canvas's CSS size, or "auto" to follow the screen
   */
  public setResolution(_val: number | "auto"): void {
    this._resolution = typeof _val === "number" && _val > 0 ? _val : "auto";
    this.applyResolution();
  }

  /**
   * Upper limit on the canvas resolution while `resolution` is "auto"; `Infinity` for
   * no limit (the screen's full `devicePixelRatio`)
   */
  public get maxDevicePixelRatio(): number {
    return this._maxDevicePixelRatio;
  }

  /**
   * Changes the resolution limit and applies it straight away, e.g. from a graphics
   * settings menu. Pass 0 or `Infinity` to remove the limit.
   * @param _val
   */
  public setMaxDevicePixelRatio(_val: number): void {
    this._maxDevicePixelRatio = _val > 0 ? _val : Infinity;
    this.applyResolution();
  }

  /**
   * The resolution the canvas should be rendered at right now: the fixed `resolution`
   * if one is set, otherwise the screen's current `devicePixelRatio` limited by
   * `maxDevicePixelRatio`
   */
  public getTargetResolution(): number {
    if (typeof this._resolution === "number") return this._resolution;
    return Math.min(window.devicePixelRatio || 1, this._maxDevicePixelRatio);
  }

  /**
   * Re-applies the resolution at the canvas's current size, so it also works when the
   * canvas isn't following the window (`autoResize: "none"`)
   */
  private applyResolution(): void {
    if (!this.renderManager.getRenderer()) return;
    this.resizeRenderer(
      this.renderManager.width,
      this.renderManager.height,
      this.autoResize,
    );
  }

  /**
   * The projection each scene's 3D camera starts with
   */
  public getDefaultCameraType(): "perspective" | "orthographic" {
    return this._defaultCameraType;
  }

  /**
   * Sets how textures are scaled unless they say otherwise: "linear" (smooth) or
   * "nearest" (hard pixels, for pixel art). It applies to textures created from now on,
   * which is every loaded asset when it is set through the config's `scaleMode`; for one
   * that is already loaded use `getTexture(key, { filter })`.
   * @param scaleMode "nearest" or "linear"
   */
  public setScaleMode(scaleMode: SCALE_MODE): void {
    if (scaleMode !== "nearest" && scaleMode !== "linear") return;
    TextureStyle.defaultOptions.scaleMode = scaleMode;
  }

  /**
   * Returns true if any loaders are loading
   */
  public isLoaderLoading(): boolean {
    return (
      this.loader.isLoading ||
      this.jsonLoader.isLoading ||
      this.wasmLoader.isLoading
    );
  }

  /**
   * Adds an analytics module after init (e.g. once the player has consented).
   * Call `initializeAnalytics()` afterwards if the handler wasn't initialised yet.
   */
  public addAnalyticsModule(_module: BaseAnalytics): void {
    this.analyticsHandler.addModule(_module);
  }

  /**
   * Gets the currently-loaded state from StateManager
   */
  public getActiveState(): State {
    return this.stateManager.getState();
  }

  /**
   * Requests haptic feedback from the platform SDK, returns true if successful
   */
  public requestHapticFeedback(): Promise<boolean> {
    if (
      !isMobile()
      // || PlayerDataSingleton.isVibrationDisabled()
    )
      return Promise.resolve(false);
    else {
      return this.platformSDK.requestHapticFeedbackAsync();
    }
  }

  /**
   * Hooks a function to be called when an unhandled error occurs
   * @param _func
   */
  public hookOnError(_func: typeof window.onerror): void {
    this._onErrorFunctions.push(_func);
  }

  /**
   * Hooks a function to be called when an unhandled promise rejection occurs
   * @param _func
   */
  public hookOnPromiseRejection(
    _func: (ev: PromiseRejectionEvent) => void,
  ): void {
    this._onPromiseRejectionFunctions.push(_func);
  }

  /**
   * Resizes the renderer to the specified width and height
   * For people who know what they're doing, otherwise use `autoResize`
   * @param _w
   * @param _h
   * @param _autoResizeVal
   */
  public resizeRenderer(
    _w: number,
    _h: number,
    _autoResizeVal?: TAutoResize,
  ): void {
    if (_autoResizeVal === "either") {
      this.autoResize =
        this.renderManager.height > this.renderManager.width
          ? "height"
          : "width";
    }
    RenderManager.configureRenderer2d(
      _w,
      _h,
      this,
      this.renderManager.getRenderer(),
    );
    if (ENGINE_DEBUG_MODE) {
      this.renderManager.createDebugGrid();
    }
  }

  /**
   * Unloads the current state and loads the specified state.
   * With config `showLoadingScreenOnStateChange`, the loading screen is shown (at 0% progress) until the
   * new state has awoken, and hidden then if `autoHideLoadingScreen` is set. It stays up if preload fails.
   * @param _newState
   * @param _params Parameters to pass to the new state
   */
  public changeState(_newState: State, _params?: unknown): Promise<void> {
    if (this._config.showLoadingScreenOnStateChange) {
      this.showLoadingScreen();
    }
    return this.stateManager.setState(_newState, _params).then(() => {
      // Skip if another changeState replaced this state while it was loading
      if (
        this._config.autoHideLoadingScreen &&
        this.getActiveState() === _newState
      ) {
        this.hideLoadingScreen();
      }
    });
  }

  /**
   * Shows the loading screen (if config `loadingScreenComponent` was set) above everything, at 0% progress
   */
  public showLoadingScreen(): void {
    if (!this.loadingScreenObject) return;
    this.setLoadingScreenProgress(0);
    this.loadingScreenObject.visible = true;
  }

  public hideLoadingScreen(): void {
    if (!this.loadingScreenObject) return;
    this.loadingScreenObject.visible = false;
  }

  public get isLoadingScreenVisible(): boolean {
    return Boolean(this.loadingScreenObject?.visible);
  }

  /**
   * Sets `progress` (0-100) on every component of the loading screen that has a `progress` property.
   * `loadAssets` calls this while the loading screen is visible.
   */
  public setLoadingScreenProgress(_progress: number): void {
    if (!this.loadingScreenObject) return;
    this.loadingScreenObject.getComponents().forEach((component) => {
      if ("progress" in component) {
        (component as unknown as { progress: number }).progress = _progress;
      }
    });
  }

  /**
   * Forces a frame render
   */
  public forceRender(): void {
    this.renderManager.getRenderer().render(this.stage);
  }

  /**
   * Sets the refresh rate of the ticker/renderer
   * @param fps
   */
  public setMaxFPS(fps: number): void {
    this.ticker.maxFPS = fps;
  }

  /**
   * Stops the ticker and pauses every running tween, so tweens carry on from the same point on `resume()`.
   * (Tweens run on wall-clock time, so stopping the ticker alone makes them jump ahead when it restarts.)
   */
  public pause(): void {
    if (this._paused) return;
    this._paused = true;
    this.ticker.stop();
    this._pausedTweens = tweenGroup
      .getAll()
      .filter((t) => t.isPlaying() && !t.isPaused());
    this._pausedTweens.forEach((t) => t.pause());
  }

  /**
   * Undoes `pause()`: resumes the paused tweens and starts the ticker
   */
  public resume(): void {
    if (!this._paused) return;
    this._paused = false;
    this._pausedTweens.forEach((t) => t.resume());
    this._pausedTweens = [];
    this.ticker.start();
  }

  /**
   * The tween group the engine updates each frame (also exported as `tweenGroup`).
   * tween.js doesn't put new tweens in any group, so add yours to this one.
   */
  public getTweenGroup(): Group {
    return tweenGroup;
  }

  public get isPaused(): boolean {
    return this._paused;
  }

  /**
   * Sets the background colour of the renderer/canvas
   * @param _col
   * @param _alpha (optional)
   */
  public setBackgroundColor(_col: number, _alpha?: number): void {
    this.renderManager.getRenderer().background.color = _col;
    if (typeof _alpha !== "undefined") {
      this.renderManager.getRenderer().background.alpha = _alpha;
    }
  }

  /**
   * Helper function for if a PIXI resource is loaded; also checks if it loaded with error
   * @param key
   */
  public hasPIXIResource(key: string): boolean {
    const exists = this.loader.has(key);
    const target = exists ? this.loader.get(key) : null;
    return exists && !(target as any)?.error;
  }

  /**
   * Gets the specified PIXI resource from the loader, if it exists
   * @param key
   * @returns The PIXI texure/spritesheet, or undefined if it doesn't exist
   */
  public getPIXIResource(key: string): PIXITexture | Spritesheet {
    const tex: any = this.loader.get(key);
    if (ENGINE_DEBUG_MODE && !tex) {
      console.warn("Failed to find texture: " + key);
    }
    if (tex?.texture) {
      return tex.texture;
    } else if (tex?.spritesheet) {
      return tex.spritesheet;
    } else {
      return tex;
    }
  }

  /**
   * Manually adds the specified asset to the PIXI loader cache
   * For people who know what they're doing.
   * @param key
   * @param asset
   */
  public cachePIXIResource(key: string, asset: any): void {
    this.loader.cache(key, asset);
  }

  /**
   * Unloads the specified asset from the PIXI loader cache.
   * Assets loaded through `loadAssets` are also unloaded from PIXI Assets, which destroys their textures.
   * @param key
   */
  public unloadPIXIResource(key: string): void {
    this.loader.unload(key);
  }

  /**
   * Records a loadtime event
   * @deprecated Not yet properly implemented
   * @param _name
   * @param _force
   */
  public recordLoadtime(_name?: string, _force?: boolean): Promise<void> {
    // const-guarded/written this way to support tree-shaking easier
    if (LOADTIME_DEBUG_MODE) {
      if (!_force) {
        return HelperFunctions.wait(1).then(() => {
          this.loadtimeMeasurer.recordLoadtime(_name);
        });
      } else {
        this.loadtimeMeasurer.recordLoadtime(_name);
      }
    }
    return Promise.resolve();
  }

  /**
   * `window.alert`s the loadtime as a string, for debugging
   */
  public alertLoadtime(): void {
    if (LOADTIME_DEBUG_MODE) {
      alert(this.exportLoadtimeAsString());
    }
  }

  /**
   * Exports the loadtime as a string, for debugging
   */
  public exportLoadtimeAsString(): string {
    if (LOADTIME_DEBUG_MODE) {
      return this.loadtimeMeasurer.exportLoadtime();
    }
  }

  /**
   * Function that is called when a resize event is called, or to force a resize
   */
  public onResize(): void {
    if (ENGINE_DEBUG_MODE) console.log("Resize triggered");
    this.resizeRenderer(window.innerWidth, window.innerHeight, this.autoResize);
    this.getActiveState()?.onResize?.(this);
  }

  /**
   * Processes a spritesheet and adds its textures to the PIXI loader cache
   * @param _spritesheet
   * @returns True on success, false on failure
   */
  public processSpritesheet(_spritesheet: Spritesheet): boolean {
    try {
      Object.keys(_spritesheet.textures).forEach((k) => {
        if (
          !Object.prototype.hasOwnProperty.call(_spritesheet.textures, k) ||
          this.hasPIXIResource(k)
        )
          return;
        this.cachePIXIResource(k, _spritesheet.textures[k]);
      });
    } catch (err) {
      console.error(err);
      return false;
    }
    return true;
  }

  /**
   * Logs an analytics event with the analytics handler
   * @param eventName
   * @param valueToSum
   * @param parameters
   */
  public logEvent(
    eventName: string,
    valueToSum?: number,
    parameters?: { [key: string]: string },
  ): void {
    parameters = parameters || {};
    return this.analyticsHandler.logEvent(eventName, valueToSum || undefined, {
      version: __WWVERSION,
      ...parameters,
    });
  }

  /**
   * Main initialization function for the engine
   * @param _initialState State to load into
   * @param _userConfig Configuration object for engine; every field is optional (see `TWhiskerConfig`)
   * @param _onProgress (optional) Callback for loading progress
   */
  public async init(
    _initialState: State,
    _userConfig: TWhiskerConfig = {},
    _onProgress?: (_val: number) => void,
  ): Promise<unknown> {
    const _config = (this._config = resolveWhiskerConfig(_userConfig));
    await this.inputManager.initialize();
    this._adjustHeightForBannerAd = _config.adjustHeightForBannerAd;
    this.pauseOnFocusLoss = _config.pauseOnFocusLoss;
    this._view3dDefaults = _config.view3d || {};
    this._maxDevicePixelRatio =
      _config.maxDevicePixelRatio > 0 ? _config.maxDevicePixelRatio : Infinity;
    this._resolution =
      typeof _config.resolution === "number" && _config.resolution > 0
        ? _config.resolution
        : "auto";
    this._defaultCameraType = _config.defaultCameraType || "perspective";
    if (_config.dracoDecoder) setDracoDecoderPath(_config.dracoDecoder);
    this.setScaleMode(_config.scaleMode);
    if (_config.autoResize === "either" || _config.autoResize === "auto") {
      this.autoResize = _config.height > _config.width ? "height" : "width";
    } else {
      this.autoResize = _config.autoResize;
    }

    if (_config.logErrors === "analytics" || _config.logErrors === "firebase") {
      // init hook
      this._setupHookOnError();

      this.hookOnError((_msg, v1, v2, v3, error) => {
        if (this.analyticsHandler) {
          this.logEvent(
            // @ts-ignore
            "Error",
            undefined,
            error
              ? {
                  msg: _msg as string,
                }
              : undefined,
          );
        }
      });

      this.hookOnPromiseRejection((ev) => {
        if (this.analyticsHandler) {
          this.logEvent(
            // @ts-ignore
            "PromiseReject",
            undefined,
            {
              reason: typeof ev.reason === "string" ? ev.reason : undefined,
              msg: (ev.reason as unknown as Error).message
                ? (ev.reason as unknown as Error).message
                : undefined,
            },
          );
        }
      });
    } else if (_config.logErrors === "sentry") {
      console.warn('`config.logErrors === "sentry"` is not yet implemented');
    }
    if (_config.loadingScreenComponent) {
      const loadingScrObject = (this.loadingScreenObject = new GameObject());
      loadingScrObject.addComponent(_config.loadingScreenComponent);
      loadingScrObject.zIndex = Number.MAX_SAFE_INTEGER;
      this.stage.addChild(loadingScrObject);
    }
    await this.renderManager.initializeRenderer(_config);
    this.renderManager.init(this, _config);
    if (_config.autoResize !== "none") this.hookResize();

    const savers: Saver[] = [new LocalStorageSaver(_config.saveKeyPrefix)];
    this.platformSdk = Engine.createPlatformSDK(_config.gamePlatform);
    this.analyticsHandler = new AnalyticsHandler([..._config.analytics]);

    try {
      await this.platformSdk.initialize();
    } catch (err) {
      console.error("Platform SDK failed to initialize", err);
    }

    // Must come after the platform SDK exists, since the callbacks are registered on it
    if (_config.pauseOnFocusLoss) {
      // Only resume if the game was running when focus was lost,
      // so we never start a ticker the game hasn't started itself
      let resumeOnFocus = false;
      this.platformSdk.addOnPauseCallback(() => {
        if (!this.ticker.started || this._paused) return;
        this.pause();
        resumeOnFocus = true;
      });
      this.platformSdk.addOnResumeCallback(() => {
        if (!resumeOnFocus) return;
        resumeOnFocus = false;
        this.resume();
      });
    }

    if (_config.autoInitAnalytics) {
      this.analyticsHandler.initialize();
    }
    this.saveHandler = new SaveHandler(savers);
    this.saveHandler.getLatestData = _config.getLatestData;
    this.saveHandler.autoSave = _config.autoSave;
    PlayerDataSingleton.initialize(
      _config.playerDataKeys,
      await this.saveHandler.load(_config.playerDataKeys),
    );
    this.saveHandler.allowedToSave = true;

    if (!_config.autoStart) {
      this.getTicker().stop();
    } else {
      this.getTicker().start();
    }

    this.platformSdk.setLoadingProgress(25);

    if (_config.showFPSTracker) {
      this.fpsDisplay = new Stats();
      this.fpsDisplay.showPanel(0); // 0: fps, 1: ms, 2: mb, 3+: custom
      document.body.appendChild(this.fpsDisplay.dom);
    }
    if (_config.showRenderStats) {
      this._renderStats = new RenderStats(this.renderManager.getRenderer());
    }

    if (ENGINE_DEBUG_MODE) {
      console.log(
        `
WhiskerWeb v%s

Engine: %O
Render mode: %s
Engine.ticker: %O
Engine.stateManager: %O
Engine.renderManager: %O
Engine.loader: %O

${LogoAscii}
`,
        __WWVERSION,
        this,
        this.renderManager.getRenderer() instanceof WebGLRenderer
          ? "WebGL"
          : "WebGPU",
        this.ticker,
        this.stateManager,
        this.renderManager,
        this.loader,
      );
    }
    Engine.hideFontPreload();

    if (ENGINE_DEBUG_MODE) {
      console.log("Loading boot assets %o", _config.bootAssets);
    }

    this.platformSdk.setLoadingProgress(42);

    const loadPromise = this.loadAssets(_config.bootAssets, (p) => {
      if (ENGINE_DEBUG_MODE) {
        console.log("BootAssets load progress %i", p);
      }
      this.platformSDK.setLoadingProgress(p);
      _onProgress?.(p);
    })
      .then(() => {
        // process spritesheets
        _config.bootAssets.forEach((e) => {
          if (this.hasPIXIResource(e.key)) {
            const asset = this.getPIXIResource(e.key);
            if (asset instanceof Spritesheet) {
              this.processSpritesheet(asset);
            }
          }
        });

        this.platformSdk.setLoadingProgress(50);
        if (ENGINE_DEBUG_MODE) {
          console.log("Successfully loaded bootassets");
        }
      })
      // changeState hides the loading screen afterwards when autoHideLoadingScreen is set
      .then(() => this.changeState(_initialState))
      .catch((err) => {
        // Fatal!
        console.error(err);
      });

    // this.DEFAULT_TEXTURE = Texture.from(DEFAULT_TEXTURE_B64);
    return Promise.allSettled([
      loadPromise,
      // HelperFunctions.waitForTruth(() => this.DEFAULT_TEXTURE.)
    ]);
  }

  /**
   * Loads the specified assets using the specified loaders.
   * Calls run one at a time (a call made during another waits for it).
   * Each loader retries a failed asset once; rejects (after everything else has loaded)
   * if any asset still failed.
   * @param _assets
   * @param _onProgress (optional) Callback for loading progress, 0 to 100
   */
  public loadAssets(
    _assets: Array<IAssetDescriptor>,
    _onProgress?: (_prog: number) => void,
  ): Promise<void> {
    const previous = this._loadAssetsPromise || Promise.resolve();
    const current = previous
      .catch((): void => undefined)
      .then(() => this._loadAssetsNow(_assets, _onProgress));
    this._loadAssetsPromise = current;
    const clear = (): void => {
      if (this._loadAssetsPromise === current) this._loadAssetsPromise = null;
    };
    current.then(clear, clear);
    return current;
  }

  private async _loadAssetsNow(
    _assets: Array<IAssetDescriptor>,
    _onProgress?: (_prog: number) => void,
  ): Promise<void> {
    const loaders: Partial<
      Record<LoaderType, PIXILoader | JSONLoader | WASMLoader>
    > = {};
    for (const asset of _assets) {
      if (!asset) continue;
      // The descriptor's path, or the embedded file a single-file build has for it
      // (a path such a build does not carry throws, which fails this call alone)
      const source = resolveEmbeddedFile(asset.path);
      const url = Engine.resolveAssetUrl(source);
      switch (asset.type) {
        // Models and environments load through Pixi's Assets as well (the 3D parsers
        // register with it), so they share the PIXI loader and its progress
        case LoaderType.PIXI:
        case LoaderType.MODEL:
        case LoaderType.ENVIRONMENT:
          this.loader.add(asset.key, url, {
            data: asset.data,
            parser: asset.parser || Engine.embeddedParser(source),
          });
          loaders[LoaderType.PIXI] = this.loader;
          break;
        case LoaderType.JSON:
          this.jsonLoader.add(asset.key, url);
          loaders[LoaderType.JSON] = this.jsonLoader;
          break;
        case LoaderType.WASM:
          this.wasmLoader.add(asset.key, url);
          loaders[LoaderType.WASM] = this.wasmLoader;
          break;
        default:
          console.warn("Unknown asset type %s for %s", asset.type, asset.key);
      }
    }

    // Each loader reports 0-100; overall progress is their average.
    // It also goes to the loading screen while that is visible.
    const report = (p: number): void => {
      if (this.isLoadingScreenVisible) this.setLoadingScreenProgress(p);
      _onProgress?.(p);
    };
    const used = Object.values(loaders);
    const progress = used.map(() => 0);
    const results = await Promise.all(
      used.map((loader, i) =>
        loader.load((p: number) => {
          progress[i] = p;
          report(progress.reduce((a, b) => a + b, 0) / progress.length);
        }),
      ),
    );
    if (used.length === 0) report(100);

    const failed: string[] = [];
    results.forEach((result) =>
      Object.keys(result || {}).forEach((key) => {
        if (!result[key].success) failed.push(key);
      }),
    );
    if (failed.length > 0) {
      throw new Error(`Failed to load assets: ${failed.join(", ")}`);
    }
    if (ENGINE_DEBUG_MODE) {
      console.log("Loaded %s", _assets.map((e) => e.key).join(", "));
    }
  }

  private static createPlatformSDK(
    _platform: TResolvedWhiskerConfig["gamePlatform"],
  ): PlatformSDK {
    if (_platform instanceof PlatformSDK) return _platform;
    if (typeof _platform === "function") return new _platform();
    if (_platform !== "offline") {
      // "capacitor" used to be built in; it's opt-in now, so the Capacitor plugins aren't always bundled
      throw new Error(
        `Unknown gamePlatform "${_platform}". For Capacitor, import { CapacitorSDK } from "whiskerweb/capacitor" ` +
          `and pass gamePlatform: CapacitorSDK (or an instance).`,
      );
    }
    return new DummySDK();
  }

  /**
   * Turns an asset descriptor's path into the URL to load. Paths are relative to the
   * `assets` folder, except ones that are already complete URLs: `data:` and `blob:`
   * URLs (assets embedded in the page, as single-file builds such as playable ads
   * need), absolute `http(s):` URLs, and root-relative paths.
   */
  private static resolveAssetUrl(_path: string | IEmbeddedAsset): string {
    if (isEmbeddedAsset(_path)) return _path.url;
    return /^(data:|blob:|https?:|\/)/i.test(_path) ? _path : `./assets/${_path}`;
  }

  /** The parser to load an embedded file with; undefined for a path or URL */
  private static embeddedParser(_path: string | IEmbeddedAsset): string | undefined {
    if (!isEmbeddedAsset(_path)) return undefined;
    // Pixi fetches images from a worker when it can. An embedded image is already in
    // memory, so there is nothing to gain, and its blob: URL is only certain to be
    // readable from the page that made it.
    if (_path.type.startsWith("image/")) loadTextures.config.preferWorkers = false;
    return parserForEmbeddedAsset(_path);
  }
  private static hideFontPreload(): void {
    const collection: HTMLCollection =
      document.getElementsByClassName("fontPreload");

    // tslint:disable-next-line:prefer-for-of
    for (let i: number = collection.length - 1; i >= 0; i--) {
      collection[i].parentNode.removeChild(collection[i]);
    }
  }

  private hookResize(): void {
    window.addEventListener("resize", () => this.onResize());
    this.onResize();
  }

  private _setupHookOnError(): void {
    // addEventListener rather than window.onerror/onunhandledrejection, so other handlers aren't replaced
    window.addEventListener(
      "unhandledrejection",
      (e: PromiseRejectionEvent) => {
        this._onPromiseRejectionFunctions.forEach((_f) => _f(e));
      },
    );
    window.addEventListener("error", (e: ErrorEvent) => {
      this._onErrorFunctions.forEach((_f) =>
        _f(e.message, e.filename, e.lineno, e.colno, e.error),
      );
    });
  }

  private readonly mainLoop: () => void = () => {
    this.deltaTime = this.ticker.deltaTime;
    if (this.fpsDisplay) this.fpsDisplay.begin();
    if (this._renderStats) this._renderStats.begin();
    // tween.js's own clock (performance.now), the same one `tween.start()` uses by default
    updateTweens();
    this.stateManager.onStep();
    // The loading screen lives on the engine stage, outside every scene
    if (this.loadingScreenObject?.visible) {
      Scene.stepObject(this.loadingScreenObject, this.deltaTime);
    }
    if (!this._pauseRendering)
      this.renderManager.getRenderer().render(this.stage);
    if (this.fpsDisplay) this.fpsDisplay.end();
    if (this._renderStats) this._renderStats.end();
  };
}
