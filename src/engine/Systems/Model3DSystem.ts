import { System } from "./System";
import type { Model3DComponent } from "../Components/Model3DComponent";

/**
 * Advances model animations (and their cross-fades). Like every system of a 3D
 * component, it is handed the frame's length in seconds.
 */
export class Model3DSystem extends System {
  public static onStep(_dt: number, _component: Model3DComponent): void {
    const player = _component.player;
    if (!player || _component.paused) return;
    // Weights first, so this frame's pose is blended with them
    _component.advanceFade(_dt);
    player.update(ENGINE.getTicker());
  }
}
