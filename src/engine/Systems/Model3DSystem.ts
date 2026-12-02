import { System } from "./System";
import type { Model3DComponent } from "../Components/Model3DComponent";

/**
 * Advances model animations (and their cross-fades) from the engine's ticker
 */
export class Model3DSystem extends System {
  public static onStep(_dt: number, _component: Model3DComponent): void {
    const player = _component.player;
    if (!player || _component.paused) return;
    const ticker = ENGINE.getTicker();
    // Weights first, so this frame's pose is blended with them
    _component.advanceFade(ticker.deltaMS / 1000);
    player.update(ticker);
  }
}
