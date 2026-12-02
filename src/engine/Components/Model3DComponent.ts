import {
  AnimationPlayer,
  AnimationState,
  Model3D,
  Model3DOptions,
  Scene3DSource,
} from "@pixi/3d";
import { Component3D } from "../Component3D";
import { System } from "../Systems/System";
import { Model3DSystem } from "../Systems/Model3DSystem";

export interface IModel3DComponentOptions
  extends Omit<
    Model3DOptions,
    "source" | "parent" | "children" | "autoUpdate"
  > {
  /**
   * The key of a loaded model (`LoaderType.MODEL`), or a `Scene3DSource`. Models built
   * from the same source share its geometry, materials and textures.
   */
  source: string | Scene3DSource;
  /**
   * Scales the model uniformly so it is this many world units tall. glTF files come in
   * any unit, so this is the easy way to get a predictable size.
   */
  fitHeight?: number;
  /**
   * Scales the model uniformly so its largest side is this many world units. Ignored
   * when `fitHeight` is set.
   */
  fitSize?: number;
  /**
   * Where the model sits relative to the GameObject3D's position:
   * - `"floor"`: standing on the object's position, centred on X/Z (good for characters)
   * - `"center"`: its bounding box centred on the object's position
   * - `"none"` (default): wherever the file put it
   */
  align?: "none" | "floor" | "center";
}

export interface IPlayAnimation3DOptions {
  /**
   * Whether the clip repeats. Left out, the clip keeps its current setting (clips loop
   * until told otherwise).
   */
  loop?: boolean;
  /**
   * Playback speed multiplier; negative plays backwards
   */
  speed?: number;
  /**
   * Seconds to cross-fade from whatever is playing. 0 or left out cuts immediately.
   */
  fade?: number;
  /**
   * Start the clip from the beginning. Defaults to true, except when asking for the clip
   * that is already playing, which then just carries on.
   */
  restart?: boolean;
  /**
   * Called when a non-looping clip finishes
   */
  onComplete?: () => void;
}

interface IFade {
  state: AnimationState;
  from: number;
  to: number;
}

/**
 * Shows a glTF model at the GameObject3D's transform and plays its animation clips.
 *
 * Animations are advanced by the engine's ticker (not Pixi's shared one), so they stay
 * in step with game logic, pause with the engine, and stop while the object is inactive.
 */
export class Model3DComponent extends Component3D<Model3D> {
  public static readonly id: string = "Model3DComponent";
  protected static readonly _system: typeof System = Model3DSystem;

  /**
   * Freezes animation playback without losing the current pose
   */
  public paused: boolean = false;

  private _current: AnimationState | null = null;
  private _fades: IFade[] = [];
  private _fadeElapsed: number = 0;
  private _fadeDuration: number = 0;

  constructor(_options: IModel3DComponentOptions | string | Scene3DSource) {
    super();
    const options: IModel3DComponentOptions =
      typeof _options === "string" || _options instanceof Scene3DSource
        ? { source: _options }
        : _options;
    const { source, fitHeight, fitSize, align, ...modelOptions } = options;
    const resolved = typeof source === "string" ? ENGINE.getModel(source) : source;
    if (!resolved) {
      throw new Error(
        `Model3DComponent: model "${String(source)}" is not loaded. ` +
          `Load it first with LoaderType.MODEL.`,
      );
    }
    this._node = new Model3D({
      ...modelOptions,
      source: resolved,
      // Stepped by Model3DSystem instead of Pixi's shared ticker
      autoUpdate: false,
    });
    this.applyFit(fitHeight, fitSize, align || "none");

    const autoPlay = modelOptions.autoPlay;
    const player = this._node.player;
    if (autoPlay && player && player.animationLabels.length > 0) {
      const label =
        typeof autoPlay === "string" ? autoPlay : player.animationLabels[0];
      if (player.getAnimation(label)) this._current = player.getState(label);
    }
  }

  public get model(): Model3D {
    return this._node;
  }

  /**
   * The model's animation player; undefined when the file has no animations
   */
  public get player(): AnimationPlayer | undefined {
    return this._node ? this._node.player : undefined;
  }

  /**
   * Names of the model's animation clips, in file order
   */
  public get animationNames(): readonly string[] {
    const player = this.player;
    return player ? player.animationLabels : [];
  }

  public hasAnimation(_name: string): boolean {
    const player = this.player;
    return Boolean(player && player.getAnimation(_name));
  }

  /**
   * Name of the clip most recently played (the one being faded to, during a cross-fade)
   */
  public get currentAnimation(): string | null {
    return this._current ? this._current.animation.label : null;
  }

  public isPlaying(): boolean {
    return Boolean(this._current && this._current.playing);
  }

  /**
   * Plays a clip, replacing whatever was playing (immediately, or cross-faded over
   * `fade` seconds). With no name, plays the model's first clip.
   * @returns The clip's state (time, loop, speed, weight), or null if there is no such clip
   */
  public play(
    _name?: string,
    _options: IPlayAnimation3DOptions = {},
  ): AnimationState | null {
    const player = this.player;
    if (!player) return null;
    const label = _name || player.animationLabels[0];
    if (!label || !player.getAnimation(label)) {
      console.warn("Model3DComponent: no animation named %s", label);
      return null;
    }
    const next = player.getState(label);
    if (_options.loop !== undefined) next.loop = _options.loop;
    if (_options.speed !== undefined) next.animationSpeed = _options.speed;
    if (_options.onComplete !== undefined) next.onComplete = _options.onComplete;

    const alreadyCurrent = next === this._current && next.playing;
    const restart =
      _options.restart !== undefined ? _options.restart : !alreadyCurrent;
    if (alreadyCurrent && !restart) return next;

    const fade = _options.fade || 0;
    const previous = this._current;
    this._current = next;

    if (fade <= 0 || !previous || previous === next) {
      // Hard cut: play() alone would blend with everything already playing
      this.endFade();
      player.stop();
      next.weight = 1;
      if (restart) next.gotoAndPlay(0);
      else next.play();
      return next;
    }

    // Cross-fade: every state still contributing ramps to 0 from where it is now,
    // while the new one ramps up to 1
    const fades: IFade[] = [];
    for (const existing of this._fades) {
      if (existing.state !== next) {
        fades.push({ state: existing.state, from: existing.state.weight, to: 0 });
      }
    }
    if (!fades.some((e) => e.state === previous)) {
      fades.push({ state: previous, from: previous.weight, to: 0 });
    }
    const wasContributing = this._fades.some((e) => e.state === next);
    if (!wasContributing) next.weight = 0;
    fades.push({ state: next, from: next.weight, to: 1 });
    if (restart || !next.playing) next.gotoAndPlay(restart ? 0 : next.time);
    this._fades = fades;
    this._fadeElapsed = 0;
    this._fadeDuration = fade;
    return next;
  }

  /**
   * Stops every clip, holding the current pose
   */
  public stop(): void {
    this.endFade();
    const player = this.player;
    if (player) player.stop();
    this._current = null;
  }

  /**
   * Advances a running cross-fade. Called by the system each frame, before the player
   * is updated.
   * @param _seconds Time since the last frame
   */
  public advanceFade(_seconds: number): void {
    if (this._fades.length === 0) return;
    this._fadeElapsed += _seconds;
    const t =
      this._fadeDuration > 0
        ? Math.min(1, this._fadeElapsed / this._fadeDuration)
        : 1;
    if (t >= 1) {
      this.endFade();
      return;
    }
    for (const fade of this._fades) {
      fade.state.weight = fade.from + (fade.to - fade.from) * t;
    }
  }

  private endFade(): void {
    for (const fade of this._fades) {
      if (fade.to === 0) {
        fade.state.stop();
        // Leave the state ready to be played on its own again
        fade.state.weight = 1;
      } else {
        fade.state.weight = fade.to;
      }
    }
    this._fades = [];
    this._fadeElapsed = 0;
    this._fadeDuration = 0;
  }

  private applyFit(
    _fitHeight: number | undefined,
    _fitSize: number | undefined,
    _align: "none" | "floor" | "center",
  ): void {
    const wantsFit = _fitHeight !== undefined || _fitSize !== undefined;
    if (!wantsFit && _align === "none") return;
    // Local bounds ignore the model's own transform, so they are in file units
    const bounds = this._node.getLocalBounds();
    const size = bounds.getSize();
    let scale = this._node.scale.x;
    if (_fitHeight !== undefined && size.y > 0) {
      scale = _fitHeight / size.y;
    } else if (_fitSize !== undefined) {
      const largest = Math.max(size.x, size.y, size.z);
      if (largest > 0) scale = _fitSize / largest;
    }
    if (wantsFit) this._node.scale.set(scale, scale, scale);
    if (_align === "none") return;
    const center = bounds.getCenter();
    const sx = this._node.scale.x;
    const sy = this._node.scale.y;
    const sz = this._node.scale.z;
    this._node.position.set(
      -center.x * sx,
      _align === "floor" ? -bounds.min.y * sy : -center.y * sy,
      -center.z * sz,
    );
  }

  public onDestroy(): void {
    this._fades = [];
    this._current = null;
    // Destroying the Model3D stops its player; the shared source is never destroyed
    super.onDestroy();
  }
}
