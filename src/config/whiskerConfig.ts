import { IData } from "../engine/Types/IData";
import { AutoDetectOptions, SCALE_MODE } from "pixi.js";
import { View3DOptions } from "@pixi/3d";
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
   * `environment`, `background`, `fog`, `resolution`, ... A scene can override them with
   * `scene.createView3D(options)`.
   */
  view3d?: View3DOptions;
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
  devicePixelRatio: number;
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
