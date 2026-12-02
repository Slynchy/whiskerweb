import { ParticleSystem3D, ParticleSystem3DOptions } from "@pixi/3d/extras";
import { Texture, Ticker } from "pixi.js";
import { Component3D } from "../Component3D";
import { System } from "../Systems/System";
import { ParticleSystem3DSystem } from "../Systems/ParticleSystem3DSystem";
import { resolveTexture3D, TTextureRef } from "../Render3D/Materials3D";

export interface IParticleSystem3DComponentOptions
  extends Omit<
    ParticleSystem3DOptions,
    "texture" | "parent" | "children" | "autoUpdate"
  > {
  /**
   * A texture (or several, for flipbook frames), each given as a texture or the key of
   * one loaded through the engine. Defaults to a hard white square.
   */
  texture?: TTextureRef | ReadonlyArray<TTextureRef>;
  /**
   * Seconds to simulate up front, so the effect is already running on its first frame
   */
  prewarm?: number;
}

/**
 * Emits particles (fire, smoke, sparks, snow, ...) from the GameObject3D's position.
 * The simulation runs in the vertex shader and the whole system draws in one call, so
 * it costs no per-particle CPU work.
 *
 * Options are those of `ParticleSystem3D`: `emitRate`, `bursts`, `shape`, `life`,
 * `speed`, `size` / `sizeEnd`, `alpha` / `alphaEnd`, `color` / `colorEnd`, `gravity`,
 * `drag`, `blendMode`, `billboard`, `capacity`.
 *
 * It is stepped by the engine's ticker, so it pauses with the engine and while its
 * object is inactive.
 */
export class ParticleSystem3DComponent extends Component3D<ParticleSystem3D> {
  public static readonly id: string = "ParticleSystem3DComponent";
  protected static readonly _system: typeof System = ParticleSystem3DSystem;

  private _prewarm: number;

  constructor(_options: IParticleSystem3DComponentOptions = {}) {
    super();
    const { texture, prewarm, ...systemOptions } = _options;
    let resolved: Texture | Texture[] | undefined;
    if (Array.isArray(texture)) {
      resolved = (texture as ReadonlyArray<TTextureRef>).map((e) =>
        resolveTexture3D(e),
      );
    } else if (texture !== undefined) {
      resolved = resolveTexture3D(texture as TTextureRef);
    }
    this._node = new ParticleSystem3D({
      ...systemOptions,
      texture: resolved,
      // Stepped by ParticleSystem3DSystem instead of Pixi's shared ticker
      autoUpdate: false,
    });
    this._prewarm = prewarm && prewarm > 0 ? prewarm : 0;
  }

  public get particles(): ParticleSystem3D {
    return this._node;
  }

  public get emitRate(): number {
    return this._node.emitRate;
  }

  public set emitRate(_val: number) {
    this._node.emitRate = _val;
  }

  public play(): void {
    this._node.play();
  }

  public stop(): void {
    this._node.stop();
  }

  /**
   * Emits a one-off burst of particles
   */
  public spawn(_count: number): void {
    this._node.spawn(_count);
  }

  /**
   * Advances the simulation. Called by the system each frame.
   */
  public update(_ticker: Ticker): void {
    if (this._prewarm > 0) {
      // Done on the first step rather than at construction: particles spawn at the
      // emitter's world position, which is only meaningful once the object has been
      // placed in the scene
      const frames = Math.ceil(this._prewarm * 60);
      this._prewarm = 0;
      // update() with no ticker advances one 60 fps frame
      for (let i = 0; i < frames; i++) this._node.update();
    }
    this._node.update(_ticker);
  }
}
