import { Sprite3D, Sprite3DOptions } from "@pixi/3d";
import { Texture } from "pixi.js";
import { Component3D } from "../Component3D";
import { resolveTexture3D, TTextureRef } from "../Render3D/Materials3D";

export interface ISprite3DComponentOptions
  extends Omit<Sprite3DOptions, "texture" | "parent" | "children"> {
  /**
   * A texture, or the key of one loaded through the engine
   */
  texture?: TTextureRef;
}

/**
 * Draws a textured quad inside the 3D scene at the GameObject3D's position: unlike a 2D
 * sprite on the stage, it shrinks with distance and can be hidden behind 3D geometry.
 *
 * By default it turns to face the camera (`billboardMode: "spherical"`); use
 * `"cylindrical"` to stay upright, or `"none"` to keep its own orientation. Size it with
 * `height` (world units; width follows the image) or `pixelSize`.
 *
 * Sprites showing frames of the same spritesheet draw together in one call.
 */
export class Sprite3DComponent extends Component3D<Sprite3D> {
  public static readonly id: string = "Sprite3DComponent";

  constructor(_options: ISprite3DComponentOptions | string = {}) {
    super();
    const options: ISprite3DComponentOptions =
      typeof _options === "string" ? { texture: _options } : _options;
    const { texture, ...spriteOptions } = options;
    this._node = new Sprite3D({
      // An explicit position works around a @pixi/3d 0.1.0 issue where a sprite whose
      // transform was never set draws 1x1 units instead of its texture's size
      position: { x: 0, y: 0, z: 0 },
      ...spriteOptions,
      texture: texture !== undefined ? resolveTexture3D(texture) : undefined,
    });
  }

  public get sprite(): Sprite3D {
    return this._node;
  }

  public get texture(): Texture {
    return this._node.texture;
  }

  public set texture(_texture: TTextureRef) {
    this._node.texture = resolveTexture3D(_texture);
  }

  public setTexture(_texture: TTextureRef): void {
    this.texture = _texture;
  }
}
