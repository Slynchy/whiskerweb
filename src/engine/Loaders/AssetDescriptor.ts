import { LoaderType } from "./LoaderType";
import { IEmbeddedAsset } from "./EmbeddedAsset";

/**
 * Describes one asset for `Engine.loadAssets` / the config's `bootAssets`
 */
export interface IAssetDescriptor {
  /**
   * The key used to read the asset back (`ENGINE.getTexture(key)`, `getModel(key)`, ...)
   */
  key: string;
  /**
   * Path relative to the `assets` folder, or a complete URL (`data:`, `blob:`,
   * `http(s):` or root-relative), which is used as it is. `data:` / `blob:` URLs have
   * no file extension, so give models and environments a `parser`.
   *
   * Or a file embedded in the script (an `IEmbeddedAsset`, which is what importing an
   * asset gives in a single-file build): its parser is chosen from its media type.
   */
  path: string | IEmbeddedAsset;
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
