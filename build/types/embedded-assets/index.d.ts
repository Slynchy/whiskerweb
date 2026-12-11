// What importing an asset file gives in a project built with whiskerweb's
// build/project.js (which uses build/embed.js): the file, carried inside the script.
//
//   import sand from "../assets/tex/sand.png";   // an IEmbeddedAsset: bytes, url, type
//
// A project gets these declarations by listing the folder above this one under
// "typeRoots" in its tsconfig.json (the template does). The extensions are the keys of
// TYPES in build/embed.js; keep the two in step.

declare module "*.png" {
  const asset: import("whiskerweb").IEmbeddedAsset;
  export default asset;
}
declare module "*.jpg" {
  const asset: import("whiskerweb").IEmbeddedAsset;
  export default asset;
}
declare module "*.jpeg" {
  const asset: import("whiskerweb").IEmbeddedAsset;
  export default asset;
}
declare module "*.webp" {
  const asset: import("whiskerweb").IEmbeddedAsset;
  export default asset;
}
declare module "*.avif" {
  const asset: import("whiskerweb").IEmbeddedAsset;
  export default asset;
}
declare module "*.hdr" {
  const asset: import("whiskerweb").IEmbeddedAsset;
  export default asset;
}
declare module "*.glb" {
  const asset: import("whiskerweb").IEmbeddedAsset;
  export default asset;
}
declare module "*.bin" {
  const asset: import("whiskerweb").IEmbeddedAsset;
  export default asset;
}
declare module "*.mp3" {
  const asset: import("whiskerweb").IEmbeddedAsset;
  export default asset;
}
declare module "*.ogg" {
  const asset: import("whiskerweb").IEmbeddedAsset;
  export default asset;
}
declare module "*.wav" {
  const asset: import("whiskerweb").IEmbeddedAsset;
  export default asset;
}
declare module "*.m4a" {
  const asset: import("whiskerweb").IEmbeddedAsset;
  export default asset;
}
declare module "*.ttf" {
  const asset: import("whiskerweb").IEmbeddedAsset;
  export default asset;
}
declare module "*.otf" {
  const asset: import("whiskerweb").IEmbeddedAsset;
  export default asset;
}
declare module "*.woff" {
  const asset: import("whiskerweb").IEmbeddedAsset;
  export default asset;
}
declare module "*.woff2" {
  const asset: import("whiskerweb").IEmbeddedAsset;
  export default asset;
}
