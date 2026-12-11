// Whiskerweb public API, assembled from the per-directory barrels (each folder's index.ts).
// Optional integrations have their own entry points so they're only bundled when imported:
// "whiskerweb/firebase", "whiskerweb/gameanalytics", "whiskerweb/capacitor" and "whiskerweb/filters".
export * from "./engine";
export * from "./config";
export * from "./lib";

// Kept at the top level for backwards compatibility (also available under `Helpers`)
export { buttonify, uid, TWEENFunctions, TWEENDirection } from "./engine/HelperFunctions/index";
export { buttonify3D, IButtonify3DSettings } from "./engine/HelperFunctions/buttonify3D";
export * as FullscreenFunctions from "./engine/HelperFunctions/fullscreenFunctions";

// Third-party re-exports
export { Easing, Tween, Group } from "@tweenjs/tween.js";
export {
  Graphics,
  Text,
  TextStyle,
  Sprite,
  Container,
  AnimatedSprite,
  Spritesheet,
  Texture,
  Rectangle,
  Matrix,
  Point,
  Color,
  CubeTexture,
} from "pixi.js";

// pixi 3d stuff (as with PIXI itself, import these from whiskerweb rather than
// installing @pixi/3d separately, so the game and the engine share one copy)
/**
 * The whole `@pixi/3d` API.
 *
 * Reaching anything through this namespace makes the bundler keep ALL of the library,
 * used or not (several hundred KB): it cannot see which members a re-exported namespace
 * is read for. Prefer the names exported one by one below, and add to them when one is
 * missing; keep the namespace for experiments and for builds where size is no concern.
 */
export * as PIXI3D from "@pixi/3d";
/**
 * The whole `@pixi/3d/extras` API: camera controllers, particle systems, post-processing
 * effects (bloom, SSAO, FXAA, ...), toon and portal materials, debug tools. The same
 * warning applies as for `PIXI3D`.
 */
export * as PIXI3DExtras from "@pixi/3d/extras";
export {
  View3D,
  Container3D,
  Mesh3D,
  Model3D,
  Sprite3D,
  BatchedMesh3D,
  ParticleContainer3D,
  Camera3D,
  DirectionalLight,
  PointLight,
  SpotLight,
  AmbientLight,
  Material3D,
  FlatMaterial,
  PhongMaterial,
  BaseMaterial3D,
  Geometry3D,
  CubeGeometry,
  SphereGeometry,
  PlaneGeometry,
  CylinderGeometry,
  ConeGeometry,
  CapsuleGeometry,
  TorusGeometry,
  TorusKnotGeometry,
  IcosahedronGeometry,
  Scene3DSource,
  AnimationPlayer,
  AnimationState,
  Vector3,
  Quaternion,
  Matrix4,
  Ray,
  Plane,
  Box,
  Sphere,
  RenderPassBit,
  // For materials with shaders of their own, and for reading a mesh's data
  createLightingBit,
  getAttributeData,
} from "@pixi/3d";
export type {
  ShaderBit,
  ColorSpace,
  AlphaMode,
  MaterialData,
  BaseMaterial3DOptions,
  CreateLightingBitOptions,
  View3DOptions,
  Container3DOptions,
  Mesh3DOptions,
  Model3DOptions,
  Material3DOptions,
  Hemisphere,
  Fog,
  ToneMapping,
  Pointer3DEvent,
  PointData3D,
  Destroy3DOptions,
} from "@pixi/3d";
export {
  OrbitCamera,
  FPSCamera,
  ParticleSystem3D,
  ToonMaterial,
  BloomEffect,
  SsaoEffect,
  FxaaEffect,
  TiltShiftEffect,
  MotionBlurEffect,
  TintEffect,
  OutlinePass,
  ConeShape,
  BoxShape,
  SphereShape,
  PointShape,
} from "@pixi/3d/extras";
