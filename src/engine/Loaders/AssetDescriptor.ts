import { LoaderType } from "./LoaderType";

/**
 * Describes one asset for `Engine.loadAssets` / the config's `bootAssets`
 */
export interface IAssetDescriptor {
  /**
   * The key used to read the asset back (`ENGINE.getTexture(key)`, `getModel(key)`, ...)
   */
  key: string;
  /**
   * Path relative to the `assets` folder
   */
  path: string;
  type: LoaderType;
  /**
   * Extra data passed to the parser. For an `.hdr` environment, `{ faceSize: 1024 }`
   * sets the cube face resolution (default: a quarter of the panorama width, max 512).
   */
  data?: unknown;
  /**
   * Forces a specific Pixi parser when the path has no usable file extension, e.g.
   * `"glb"` or `"gltf"` for a `blob:` URL
   */
  parser?: string;
}
