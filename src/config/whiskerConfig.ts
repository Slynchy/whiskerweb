import { IData } from "../engine/Types/IData";
import { AutoDetectOptions, SCALE_MODE } from "pixi.js";
import { IView3DLayerOptions } from "../engine/Scene3DLayer";
import { Component } from "../engine/Component";
import { IAssetDescriptor } from "../engine/Loaders/AssetDescriptor";
import { PlatformSDK } from "../engine/PlatformSDKs/PlatformSDK";

export type TWhiskerConfig = {
  renderType?: "webgpu" | "webgl";
  bootAssets: Array<IAssetDescriptor>;
  loadingScreenComponent: Component | null;
  autoHideLoadingScreen?: boolean;
  width: number;
  height: number;
  showFPSTracker: boolean;
  backgroundColor: number;
  backgroundAlpha: number;
  antialias: boolean; // also enables MSAA for 3D views
  sharedTicker: boolean;
  sharedLoader: boolean;
  autoStart: boolean;
  roundPixels?: boolean;
  playerDataKeys: string[];
  /**
   * Projection used by the camera of each scene's 3D view; defaults to "perspective"
   */
  defaultCameraType?: "perspective" | "orthographic";
  /**
   * Defaults for every scene's 3D view: `shadowQuality`, `toneMapping`, `exposure`,
   * `environment`, `background`, `fog`, `maxResolution`, ... A scene can override them
   * with `scene.createView3D(options)`.
   */
  view3d?: IView3DLayerOptions;
  /**
   * Where the Draco mesh decoder is fetched from, to self-host it. Only used when a
   * loaded glTF model is Draco-compressed; defaults to Google's hosted build.
   */
  dracoDecoder?: { jsUrl?: string; wasmUrl?: string };
  /**
   * Extra options merged into the Pixi renderer's creation options, for anything the
   * fields above don't cover (e.g. `{ webgl: { useBackBuffer: true } }`, which 3D glass
   * needs on WebGL to refract the 2D drawn behind it)
   */
  rendererOptions?: Partial<AutoDetectOptions>;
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
   * pixels to fill there for little visible difference. Leave it out for no limit. To
   * lower only the 3D scene and keep 2D at full sharpness, use `view3d.maxResolution`
   * instead (or as well).
   */
  maxDevicePixelRatio?: number;
  /**
   * @deprecated No longer needed: the engine reads the screen's `devicePixelRatio`
   * itself. Use `resolution` for a fixed value, or `maxDevicePixelRatio` for a limit.
   * Still accepted so existing configs keep working, but all it does is set the
   * resolution the renderer starts with, which the first resize replaces unless
   * `autoResize` is "none".
   */
  devicePixelRatio?: number;
  autoResize: "auto" | "either" | "width" | "height" | "none"; // "auto" behaves the same as "either"
  // maintainResolution: boolean; // if true, continue using config resolution even if canvas size changes
  gamePlatform: "offline" | "capacitor" | (new () => PlatformSDK); // or a custom PlatformSDK subclass
  autoSave: number | 0; // if >0, then save every specified milliseconds
  getLatestData: (e: IData[]) => IData;
  logErrors: "none" | "firebase" | "sentry"; // sentry not yet supported
  autoInitFirebase: boolean;
  adjustHeightForBannerAd: boolean;
  scaleMode: SCALE_MODE;
  printFatalErrorsToHTML: boolean;
  pauseOnFocusLoss: boolean;
  autoInitAnalytics: boolean;
  // autoLoadState: State | null,
};
