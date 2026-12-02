import { Ticker } from "pixi.js";
import { System } from "./System";
import type { Component3D } from "../Component3D";

interface IUpdatable extends Component3D {
  update(_ticker: Ticker): void;
}

/**
 * Steps orbit / first-person camera controllers from the engine's ticker
 */
export class CameraController3DSystem extends System {
  public static onStep(_dt: number, _component: IUpdatable): void {
    _component.update(ENGINE.getTicker());
  }
}
