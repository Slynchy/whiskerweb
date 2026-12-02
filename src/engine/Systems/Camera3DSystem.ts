import { System } from "./System";
import type { Camera3DComponent } from "../Components/Camera3DComponent";

/**
 * Applies camera activations once their object is in a scene
 */
export class Camera3DSystem extends System {
  public static onStep(_dt: number, _component: Camera3DComponent): void {
    _component.sync();
  }
}
