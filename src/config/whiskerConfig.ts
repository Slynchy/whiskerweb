import { IData } from "../engine/Types/IData";
import { AutoDetectOptions, SCALE_MODE } from "pixi.js";
import { IView3DLayerOptions } from "../engine/Scene3DLayer";
import { Component } from "../engine/Component";
import { IAssetDescriptor } from "../engine/Loaders/AssetDescriptor";
import { PlatformSDK } from "../engine/PlatformSDKs/PlatformSDK";
import { BaseAnalytics } from "../engine/Analytics/BaseAnalytics";

/** An asset to load at boot: the same descriptor `loadAssets` takes */
export type TBootAsset = IAssetDescriptor;

/**
 * Engine configuration, passed to `engine.init`. Every field is optional;
 * the defaults are listed here and applied by `resolveWhiskerConfig`.
 */
export type TWhiskerConfig = {
  // --- Rendering ---
  /** Preferred renderer; falls back to WebGL. Default "webgpu" */
  renderType?: "webgpu" | "webgl";
  /** Initial stage size. Default window.innerWidth / window.innerHeight */
  width?: number;
  height?: number;
  /** How the canvas follows the window. "auto" is the same as "either". Default "either" */
  autoResize?: "auto" | "either" | "width" | "height" | "none";
  /**
   * The resolution the canvas is rendered at, as a multiple of its CSS size:
   * - `"auto"` (the default): the screen's `devicePixelRatio`, limited by
   *   `maxDevicePixelRatio`. It is re-read whenever the canvas resizes, so it stays
   *   right after browser zoom or a move to another monitor.
   * - a number: exactly that on every screen, e.g. 1 for the cheapest rendering.
   *
   * It changes sharpness and cost only; positions and sizes are always in CSS pixels.
   * Change it at runtime with `ENGINE.setResolution()`.
   */
  resolution?: number | "auto";
  /**
   * Upper limit on the canvas resolution when `resolution` is "auto". Phone screens
   * often have a `devicePixelRatio` of 2.5 to 3.5; capping it at 2 roughly halves the
   * pixels to fill there for little visible difference. Default Infinity (no limit).
   * To lower only the 3D scene and keep 2D at full sharpness, use
   * `view3d.maxResolution` instead (or as well).
   */
  maxDevicePixelRatio?: number;
  /**
   * @deprecated Use `resolution` for a fixed value, or `maxDevicePixelRatio` for a
   * limit. All this does is set the resolution the renderer starts with, which the
   * first resize replaces unless `autoResize` is "none". Default window.devicePixelRatio
   */
  devicePixelRatio?: number;
  /** Default 0x000000 */
  backgroundColor?: number;
  /** Default 1 */
  backgroundAlpha?: number;
  /** Also enables MSAA for 3D views. Default false */
  antialias?: boolean;
  /** Default false */
  roundPixels?: boolean;
  /** Default scale mode for textures created after init. Default "linear" */
  scaleMode?: SCALE_MODE;
  /** Keep the bottom 60px clear for a banner ad. Default false */
  adjustHeightForBannerAd?: boolean;
  /** Show a stats.js FPS panel. Default false */
  showFPSTracker?: boolean;
  /**
   * Shows what each frame costs in a corner of the page: frame time, draw calls,
   * triangles, texture uploads and render-target binds (see `RenderStats`). The numbers
   * to watch when a scene has to run on a low-end phone. For development only.
   * Default false
   */
  showRenderStats?: boolean;
  /**
   * Extra options merged into the Pixi renderer's creation options, for anything the
   * fields above don't cover (e.g. `{ webgl: { useBackBuffer: true } }`, which 3D glass
   * needs on WebGL to refract the 2D drawn behind it). Default {}
   */
  rendererOptions?: Partial<AutoDetectOptions>;

  // --- 3D ---
  /** Projection used by the camera of each scene's 3D view. Default "perspective" */
  defaultCameraType?: "perspective" | "orthographic";
  /**
   * Defaults for every scene's 3D view: `shadowQuality`, `toneMapping`, `exposure`,
   * `environment`, `background`, `fog`, `maxResolution`, ... A scene can override them
   * with `scene.createView3D(options)`. Default {}
   */
  view3d?: IView3DLayerOptions;
  /**
   * Where the Draco mesh decoder is fetched from, to self-host it. Only used when a
   * loaded glTF model is Draco-compressed. Default null (Google's hosted build)
   */
  dracoDecoder?: { jsUrl?: string; wasmUrl?: string } | null;

  // --- Main loop ---
  /** Start the ticker during init; with false nothing updates or renders until a state starts it. Default true */
  autoStart?: boolean;
  /** engine.pause() on window blur, engine.resume() on focus. Default false */
  pauseOnFocusLoss?: boolean;

  // --- Assets and loading screen ---
  /** Loaded before the first state. Paths are relative to ./assets/, or imported (embedded) files. Default [] */
  bootAssets?: TBootAsset[];
  /** Component for a loading-screen GameObject drawn above everything. Default null (no loading screen) */
  loadingScreenComponent?: Component | null;
  /** Hide the loading screen once the first state (and, with showLoadingScreenOnStateChange, each later state) has awoken. Default false */
  autoHideLoadingScreen?: boolean;
  /** Show the loading screen again during every changeState, with loadAssets progress. Default false */
  showLoadingScreenOnStateChange?: boolean;

  // --- Saved data ---
  /** The only keys PlayerDataSingleton accepts. Default [] */
  playerDataKeys?: string[];
  /** Save changed keys every N ms (and when the page is hidden); 0 turns autosave off. Default 1000 */
  autoSave?: number;
  /** Prepended to every localStorage key, so games on the same origin don't collide. Default "" */
  saveKeyPrefix?: string;
  /** Picks the data to use when there are several savers. Default: the first saver's */
  getLatestData?: (e: IData[]) => IData;

  // --- Platform and analytics ---
  /** "offline" (DummySDK), a PlatformSDK subclass (constructed with no arguments), or an instance. Default "offline" */
  gamePlatform?: "offline" | PlatformSDK | (new () => PlatformSDK);
  /** Analytics modules, e.g. GameAnalytics from "whiskerweb/gameanalytics". Default [] */
  analytics?: BaseAnalytics[];
  /** Initialise the analytics modules during init. Default true */
  autoInitAnalytics?: boolean;
  /** "analytics" logs uncaught errors and promise rejections as analytics events ("firebase" is an old name for it). Default "none" */
  logErrors?: "none" | "analytics" | "firebase" | "sentry";
};

/** A config with every default applied */
export type TResolvedWhiskerConfig = Required<TWhiskerConfig>;

/**
 * Applies the defaults to a config. Fields that are missing or undefined get the default.
 */
export function resolveWhiskerConfig(_config: TWhiskerConfig = {}): TResolvedWhiskerConfig {
  const resolved: TResolvedWhiskerConfig = {
    renderType: "webgpu",
    width: window.innerWidth,
    height: window.innerHeight,
    autoResize: "either",
    resolution: "auto",
    maxDevicePixelRatio: Infinity,
    devicePixelRatio: window.devicePixelRatio || 1,
    backgroundColor: 0x000000,
    backgroundAlpha: 1,
    antialias: false,
    roundPixels: false,
    scaleMode: "linear",
    adjustHeightForBannerAd: false,
    showFPSTracker: false,
    showRenderStats: false,
    rendererOptions: {},
    defaultCameraType: "perspective",
    view3d: {},
    dracoDecoder: null,
    autoStart: true,
    pauseOnFocusLoss: false,
    bootAssets: [],
    loadingScreenComponent: null,
    autoHideLoadingScreen: false,
    showLoadingScreenOnStateChange: false,
    playerDataKeys: [],
    autoSave: 1000,
    saveKeyPrefix: "",
    getLatestData: (_data: IData[]) => _data[0],
    gamePlatform: "offline",
    analytics: [],
    autoInitAnalytics: true,
    logErrors: "none",
  };
  for (const key of Object.keys(_config) as Array<keyof TWhiskerConfig>) {
    if (_config[key] !== undefined) {
      (resolved as Record<string, unknown>)[key] = _config[key];
    }
  }
  return resolved;
}
