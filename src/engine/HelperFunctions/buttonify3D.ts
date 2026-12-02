import { Container3D, Pointer3DEvent } from "@pixi/3d";
import { Container } from "pixi.js";
import { buttonify } from "./buttonify";

interface IButtonify3DState {
  pointerOver: boolean;
  pointerDown: boolean;
}

type TButtonify3DHandler = (
  ev: Pointer3DEvent,
  _state: IButtonify3DState,
) => void;

export interface IButtonify3DSettings {
  disableButtonMode?: boolean;
  trackMovementOutsideElement?: boolean;

  onFire: TButtonify3DHandler;

  onPointerUp?: TButtonify3DHandler;
  onPointerDown?: TButtonify3DHandler;
  onPointerOver?: TButtonify3DHandler;
  onPointerOut?: TButtonify3DHandler;
  onPointerMove?: TButtonify3DHandler;
}

/**
 * `buttonify` for 3D objects: makes a `GameObject3D` (or any `Container3D`, such as a
 * mesh or a whole loaded model) clickable, with the same settings as the 2D version.
 *
 * Events carry the 3D extras: `ev.hit3D` (where the ray struck) and `ev.target3D`.
 *
 * A mesh is picked against its bounding box unless you give it a tighter `hitVolume`
 * (`"geometry"` for per-triangle accuracy). 2D objects drawn over the 3D view receive
 * the pointer first.
 */
export function buttonify3D<T extends Container3D>(
  _target: T | T[],
  _settings: IButtonify3DSettings,
): void {
  // 3D nodes expose the same federated event API as Pixi containers (`interactive`,
  // `cursor`, `on(...)`), so the 2D implementation drives them unchanged
  buttonify(
    _target as unknown as Container | Container[],
    _settings as unknown as Parameters<typeof buttonify>[1],
  );
}
