/**
 * A file carried inside the script, for builds that must be a single file (playable
 * ads). This is what importing an asset gives when the build uses the framework's
 * `build/embed.js` plugin:
 *
 * ```ts
 * import sand from "../assets/tex/sand.png";
 * ENGINE.loadAssets([{ key: "sand", path: sand, type: LoaderType.PIXI }]);
 * ```
 *
 * TypeScript learns what such an import gives from the framework's
 * `build/types/embedded-assets`, which a project lists under "typeRoots" in its
 * tsconfig.json (the template does).
 *
 * Nothing is decoded until `bytes` or `url` is first read.
 */
export interface IEmbeddedAsset {
  /**
   * The file's contents. Shared, not a copy: hand a copy (`bytes.slice()`) to anything
   * that takes its buffer over, such as `decodeAudioData`.
   */
  readonly bytes: Uint8Array;
  /** A `blob:` URL of the file, made on first use and kept for the life of the page */
  readonly url: string;
  /** The file's media type, e.g. "image/png" or "model/gltf-binary" */
  readonly type: string;
  /** The file's size in bytes */
  readonly size: number;
}

/** Whether an asset descriptor's `path` is an embedded file rather than an address */
export function isEmbeddedAsset(_path: unknown): _path is IEmbeddedAsset {
  return (
    typeof _path === "object" &&
    _path !== null &&
    typeof (_path as IEmbeddedAsset).type === "string" &&
    "url" in _path
  );
}

/**
 * The Pixi parser for an embedded file. Its `blob:` URL has no file extension to go
 * by, so the parser is named from the media type.
 */
export function parserForEmbeddedAsset(_asset: IEmbeddedAsset): string | undefined {
  if (_asset.type === "image/vnd.radiance") return "hdr";
  if (_asset.type.startsWith("image/")) return "texture";
  if (_asset.type === "model/gltf-binary") return "glb";
  if (_asset.type === "model/gltf+json") return "gltf";
  if (_asset.type.startsWith("font/")) return "web-font";
  return undefined;
}

/** The files of the assets folder, by path, in a single-file build; null in any other */
let folder: Map<string, IEmbeddedAsset> | null = null;

/**
 * Hands the engine the files of the assets folder, embedded in the script. Called by a
 * single-file build before the game starts (see the framework's `build/project.js`);
 * a game has no reason to call it.
 * @param _files Each file by its path inside the assets folder, e.g. "models/fox.glb"
 */
export function registerEmbeddedFiles(_files: Record<string, IEmbeddedAsset>): void {
  if (!folder) folder = new Map();
  for (const path of Object.keys(_files)) folder.set(path, _files[path]);
}

/**
 * What to load for an asset descriptor's `path`. In a single-file build a path into
 * the assets folder becomes the embedded file; there is nothing beside the page to
 * fetch, so a path that is not among them is an error. Everything else is unchanged.
 */
export function resolveEmbeddedFile(
  _path: string | IEmbeddedAsset,
): string | IEmbeddedAsset {
  if (!folder || typeof _path !== "string") return _path;
  // Complete addresses are fetched as they are
  if (/^(data:|blob:|https?:|\/)/i.test(_path)) return _path;
  const found = folder.get(_path.replace(/^\.\//, ""));
  if (!found) {
    throw new Error(
      `"${_path}" is not in this single-file build. It carries the files that were in the assets folder when it was built, and the assets the code imports.`,
    );
  }
  return found;
}
