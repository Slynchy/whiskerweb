import type { Renderer } from "pixi.js";

/**
 * What a frame cost, averaged over the last half second
 */
export interface IRenderStatsSample {
  /** Frames per second */
  fps: number;
  /** Milliseconds the engine spent on a frame: stepping the game and issuing its draws */
  frameMs: number;
  /** Draw calls per frame; -1 where they can't be counted (WebGPU) */
  drawCalls: number;
  /** Triangles drawn per frame, instances included; -1 where they can't be counted */
  triangles: number;
  /** Texture uploads per frame (data textures and redrawn canvases alike) */
  textureUploads: number;
  /**
   * Times per frame an off-screen render target was bound: shadow maps, post effects,
   * a 3D scene drawn at its own resolution. 0 when everything goes straight to the canvas.
   */
  renderTargets: number;
}

const DRAWS = [
  "drawElements",
  "drawArrays",
  "drawElementsInstanced",
  "drawArraysInstanced",
] as const;
const UPLOADS = ["texImage2D", "texSubImage2D", "texImage3D", "texSubImage3D"] as const;
const INTERVAL_MS = 500;

/**
 * Counts what the renderer is asked to do each frame, and shows it in a corner of the
 * page: frame rate and frame time, draw calls, triangles, texture uploads and render
 * targets. These are the numbers that decide whether a scene runs on a low-end phone,
 * and none of them can be read off a frame-rate counter: a desktop holds 60 fps long
 * after a phone has given up.
 *
 * Turn it on with `showRenderStats` in the engine's config. `ENGINE.renderStats.sample`
 * is the latest reading, for logging or for a test to assert on.
 *
 * The counts come from wrapping the WebGL context's own functions, so they include
 * everything drawn through it (2D, 3D, shadow passes). On WebGPU only the frame rate
 * and frame time are measured. The frame time is CPU time: how long the GPU then takes
 * over those draws is not visible to a page, which is why the counts matter.
 */
export class RenderStats {
  public readonly dom: HTMLDivElement;
  /** The latest reading; all zero until the first half second has passed */
  public sample: IRenderStatsSample = {
    fps: 0,
    frameMs: 0,
    drawCalls: 0,
    triangles: 0,
    textureUploads: 0,
    renderTargets: 0,
  };

  private readonly gl: WebGL2RenderingContext | null;
  private readonly originals: Record<string, Function> = {};
  private drawCalls: number = 0;
  private triangles: number = 0;
  private uploads: number = 0;
  private targets: number = 0;
  private frames: number = 0;
  private busyMs: number = 0;
  private frameStart: number = 0;
  private intervalStart: number = performance.now();

  constructor(_renderer: Renderer) {
    this.gl = (_renderer as unknown as { gl?: WebGL2RenderingContext }).gl || null;
    if (this.gl) this.wrap(this.gl);

    this.dom = document.createElement("div");
    this.dom.style.cssText =
      "position:fixed;top:0;right:0;z-index:10000;padding:4px 6px;" +
      "font:11px/1.35 monospace;white-space:pre;text-align:right;" +
      "color:#9f9;background:rgba(0,0,0,0.7);pointer-events:none";
    document.body.appendChild(this.dom);
  }

  /** Call before the frame's work */
  public begin(): void {
    this.frameStart = performance.now();
  }

  /** Call once the frame has been rendered */
  public end(): void {
    const now = performance.now();
    this.busyMs += now - this.frameStart;
    this.frames++;
    const elapsed = now - this.intervalStart;
    if (elapsed < INTERVAL_MS) return;

    const frames = this.frames;
    const counted = this.gl !== null;
    this.sample = {
      fps: (frames * 1000) / elapsed,
      frameMs: this.busyMs / frames,
      drawCalls: counted ? this.drawCalls / frames : -1,
      triangles: counted ? this.triangles / frames : -1,
      textureUploads: counted ? this.uploads / frames : -1,
      renderTargets: counted ? this.targets / frames : -1,
    };
    this.drawCalls = this.triangles = this.uploads = this.targets = 0;
    this.frames = 0;
    this.busyMs = 0;
    this.intervalStart = now;
    this.show();
  }

  public destroy(): void {
    const gl = this.gl as unknown as Record<string, Function>;
    if (gl) for (const name of Object.keys(this.originals)) gl[name] = this.originals[name];
    this.dom.remove();
  }

  private show(): void {
    const s = this.sample;
    let text = `${s.fps.toFixed(0)} fps  ${s.frameMs.toFixed(1)} ms`;
    if (s.drawCalls >= 0) {
      const triangles =
        s.triangles >= 10000 ? `${(s.triangles / 1000).toFixed(0)}k` : s.triangles.toFixed(0);
      text +=
        `\n${s.drawCalls.toFixed(0)} draws  ${triangles} tris` +
        `\n${s.textureUploads.toFixed(0)} uploads  ${s.renderTargets.toFixed(0)} targets`;
    }
    this.dom.textContent = text;
  }

  private wrap(_gl: WebGL2RenderingContext): void {
    const gl = _gl as unknown as Record<string, Function>;
    // The wrappers below run with the GL context as `this`
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const stats = this;
    const perPrimitive = (_mode: number, _count: number): number => {
      if (_mode === _gl.TRIANGLES) return _count / 3;
      if (_mode === _gl.TRIANGLE_STRIP || _mode === _gl.TRIANGLE_FAN) return Math.max(0, _count - 2);
      return 0;
    };
    for (const name of DRAWS) {
      const original = gl[name];
      this.originals[name] = original;
      // Where the vertex count and the instance count sit in each call's arguments
      const countAt = name === "drawElements" || name === "drawElementsInstanced" ? 1 : 2;
      const instancesAt =
        name === "drawElementsInstanced" ? 4 : name === "drawArraysInstanced" ? 3 : -1;
      gl[name] = function (this: unknown, ...args: number[]): unknown {
        stats.drawCalls++;
        stats.triangles +=
          perPrimitive(args[0], args[countAt]) * (instancesAt < 0 ? 1 : args[instancesAt]);
        return original.apply(this, args);
      };
    }
    for (const name of UPLOADS) {
      const original = gl[name];
      this.originals[name] = original;
      gl[name] = function (this: unknown, ...args: unknown[]): unknown {
        stats.uploads++;
        return original.apply(this, args);
      };
    }
    const bind = gl.bindFramebuffer;
    this.originals.bindFramebuffer = bind;
    gl.bindFramebuffer = function (this: unknown, ...args: unknown[]): unknown {
      // Binding null goes back to the canvas
      if (args[1]) stats.targets++;
      return bind.apply(this, args);
    };
  }
}
