import { System } from "./System";
import type { ParticleSystem3DComponent } from "../Components/ParticleSystem3DComponent";

/**
 * Steps particle systems from the engine's ticker
 */
export class ParticleSystem3DSystem extends System {
  public static onStep(
    _dt: number,
    _component: ParticleSystem3DComponent,
  ): void {
    _component.update(ENGINE.getTicker());
  }
}
