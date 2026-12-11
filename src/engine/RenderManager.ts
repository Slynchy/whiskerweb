import { Engine } from "./Engine";
import {
  AbstractRenderer,
  autoDetectRenderer,
  Graphics,
  Renderer,
  WebGLRenderer,
  AutoDetectOptions,
} from "pixi.js";
import { TResolvedWhiskerConfig } from "../config/whiskerConfig";
import { ENGINE_DEBUG_MODE } from "./Constants/Constants";
import isMobile from "is-mobile";
import { ENGINE_ERROR } from "./ErrorCodes/EngineErrorCodes";

export class RenderManager {
  private canvasElement: HTMLCanvasElement;
  private renderer2d: Renderer;
  private debugGrid: Graphics;

  constructor(_engine: Engine) {
    // this.canvasElement = document.createElement("canvas") as HTMLCanvasElement;
  }

  public createDebugGrid(): void {
    if (this.debugGrid) {
      this.debugGrid.removeFromParent();
      this.debugGrid.destroy();
      this.debugGrid = null;
    }

    const debugGrid = (this.debugGrid = new Graphics());
    // debugGrid.strokeStyle.width = 5;
    // debugGrid.strokeStyle.color = 0x00ff00;
    // debugGrid.strokeStyle.alpha = 0.3;
    // debugGrid.strokeStyle = (5, 0x00FF00, 0.3, 0.5);
    debugGrid
      .lineTo(this.renderer2d.width, 0)
      .lineTo(this.renderer2d.width, this.renderer2d.height)
      .lineTo(0, this.renderer2d.height)
      .lineTo(0, 0)
      .lineTo(this.renderer2d.width, this.renderer2d.height)
      .moveTo(0, this.renderer2d.height)
      .lineTo(this.renderer2d.width, 0)
      .stroke({
        color: 0x00ff00,
        width: 4,
        alpha: 0.3,
      });
    ENGINE["getStage"]().addChild(debugGrid);
    ENGINE["getStage"]().setChildIndex(debugGrid, 0);
  }

  public async initializeRenderer(_config: TResolvedWhiskerConfig): Promise<void> {
    // css stuff first
    document.body.style.margin = `0 0 0 0`;
    document.body.style.backgroundColor = "#000000";
    document.body.style.overflow = "hidden";
    document.body.style.backgroundRepeat = "no-repeat";
    document.body.style.backgroundSize = "100% 100%";

    if (!document.querySelector('meta[name="viewport"]')) {
      // Without it a phone lays the page out about 980px wide, and the canvas is then
      // rendered at that width times devicePixelRatio: several times more pixels than
      // the screen has, with everything drawn tiny
      console.warn(
        "whiskerweb: this page has no viewport meta tag, so phones will render it at " +
          "several times their screen resolution. Add " +
          '<meta name="viewport" content="width=device-width, initial-scale=1.0"> ' +
          "to the page's <head>.",
      );
    }

    const settings: Partial<AutoDetectOptions> = {
      preference: _config.renderType,
      // canvas: this.canvasElement,
      backgroundAlpha: _config.backgroundAlpha,
      antialias: _config.antialias,
      backgroundColor: _config.backgroundColor,
      resolution: RenderManager.initialResolution(_config),
      roundPixels: _config.roundPixels,
      width: _config.width,
      height: _config.height,
      // Keep the canvas CSS size equal to the stage size (1 stage unit = 1 CSS pixel),
      // so the resolution only affects sharpness, never on-screen size
      autoDensity: true,
      ..._config.rendererOptions,
    };
    // DOMAdapter.set(WebWorkerAdapter);
    this.renderer2d = await autoDetectRenderer(settings)
      .catch((err) => {
        console.warn(err);
        settings.preference = "webgl";
        return autoDetectRenderer(settings);
      })
      .catch(() => {
        throw new Error(ENGINE_ERROR.WEBGL_UNSUPPORTED);
      });
    if (ENGINE_DEBUG_MODE) {
      console.log(
        "Initialized renderer to be %s",
        this.renderer2d instanceof WebGLRenderer ? "WebGL" : "WebGPU",
      );
    }

    this.canvasElement = this.renderer2d.canvas;
    this.canvasElement.id = "ui-canvas";
    this.canvasElement.style.position = "absolute";
    this.canvasElement.style.transform = "translateX(-50%) translateY(-50%)";
    this.canvasElement.style.left = "50%";
    this.canvasElement.style.top = "50%";
    document.body.appendChild(this.canvasElement);
    this.canvasElement.oncontextmenu = function (e) {
      e.preventDefault();
      e.stopPropagation();
    };

    if (ENGINE_DEBUG_MODE) {
      // this.createDebugGrid();
    }
  }

  /**
   * Width of the visible stage area, in the same units used to position objects
   * (CSS pixels; not multiplied by resolution).
   */
  public get width(): number {
    return this.renderer2d.screen.width;
  }

  /**
   * Height of the visible stage area, in the same units used to position objects.
   */
  public get height(): number {
    return this.renderer2d.screen.height;
  }

  /**
   * The resolution to create the renderer at. Normally the same value every later
   * resize works out (see `Engine.getTargetResolution`); the deprecated
   * `devicePixelRatio` config field, when given, stands in for the screen's value here
   * only, which is all it ever did.
   */
  private static initialResolution(_config: TResolvedWhiskerConfig): number {
    if (typeof _config.resolution === "number" && _config.resolution > 0) {
      return _config.resolution;
    }
    const screen =
      _config.devicePixelRatio > 0
        ? _config.devicePixelRatio
        : window.devicePixelRatio || 1;
    const max =
      _config.maxDevicePixelRatio > 0 ? _config.maxDevicePixelRatio : Infinity;
    return Math.min(screen, max);
  }

  public static configureRenderer2d(
    _w: number,
    _h: number,
    _engine: Engine,
    _renderer: Renderer,
  ): void {
    // The stage is sized in CSS pixels so objects look the same size at any devicePixelRatio;
    // the canvas backing store is rendered at the engine's resolution, so higher = sharper, not bigger.
    // By default that is the live devicePixelRatio (so it stays sharp after browser zoom or moving
    // to another monitor), capped by maxDevicePixelRatio; a fixed `resolution` overrides both.
    const resolution = _engine.getTargetResolution();
    AbstractRenderer.defaultOptions.resolution = resolution;

    // A banner ad covers the bottom 60px: the stage is made that much shorter and the
    // canvas is kept clear of it (rather than squashing the full-height image into less space)
    const bannerHeight = _engine["_adjustHeightForBannerAd"] ? 60 : 0;
    const height = _h - bannerHeight;
    const windowHeight = window.innerHeight - bannerHeight;
    _renderer.resize(_w, height, resolution);

    if (_engine["autoResize"] === "width") {
      const val = !isMobile()
        ? Math.ceil(Math.min(windowHeight, height * (window.innerWidth / _w)))
        : windowHeight;
      // _renderer.resize(window.innerWidth, val);
      _renderer.canvas.style.width = `${window.innerWidth}px`;
      _renderer.canvas.style.height = `${val}px`;
      if (bannerHeight > 0) {
        _renderer.canvas.style.transform = `translateX(0%) translateY(0%)`;
        _renderer.canvas.style.top = `0%`;
      } else {
        _renderer.canvas.style.transform = `translateX(0%) translateY(-50%)`;
        _renderer.canvas.style.top = `50%`;
      }
      _renderer.canvas.style.left = `0%`;
    } else if (_engine["autoResize"] === "height") {
      const val = !isMobile()
        ? Math.ceil(Math.min(window.innerWidth, _w * (windowHeight / height)))
        : window.innerWidth;
      // _renderer.resize(val, window.innerHeight);
      _renderer.canvas.style.height = `${windowHeight}px`;
      _renderer.canvas.style.width = `${val}px`;
      _renderer.canvas.style.transform = `translateX(-50%) translateY(0%)`;
      _renderer.canvas.style.top = `0%`;
      _renderer.canvas.style.left = `50%`;
    } else {
      _renderer.canvas.style.width =
        Math.ceil(Math.min(_w, window.innerWidth)) + "px";
      _renderer.canvas.style.height =
        Math.ceil(Math.min(height, windowHeight)) + "px";
    }
  }

  public getRenderer(): Renderer {
    return this.renderer2d;
  }

  public init(_engine: Engine, _config: TResolvedWhiskerConfig): void {}
}
