export { Component, AnyComponent } from "./engine/Component";
export { System } from "./engine/Systems/System";
export { Engine, ITextureSampling } from "./engine/Engine";
export { GameObject } from "./engine/GameObject";
export { GameObject3D, IGameObject3DOptions } from "./engine/GameObject3D";
export { Component3D } from "./engine/Component3D";
export { Scene3DLayer, IView3DLayerOptions } from "./engine/Scene3DLayer";
export { Loader } from "./engine/Loaders/Loader";
export { PIXILoader } from "./engine/Loaders/PIXILoader";
export { Scene } from "./engine/Scene";
export { State } from "./engine/State";
export { StateManager } from "./engine/StateManager";
export { RenderManager } from "./engine/RenderManager";
export * as Constants from "./engine/Constants/Constants";
export { LoadtimeMeasurer } from "./engine/Debug/LoadtimeMeasurer";
export { RenderStats, IRenderStatsSample } from "./engine/Debug/RenderStats";
export { ENGINE_ERROR } from "./engine/ErrorCodes/EngineErrorCodes";
export { PlayerDataSingleton } from "./engine/PlayerDataSingleton";

export { StressTestState } from "./engine/States/StressTestState";

export { NODE } from "./engine/ModularPathFinding/Node";
export { PathAlgo } from "./engine/ModularPathFinding/PathAlgo";
export { BreadthFirst } from "./engine/ModularPathFinding/BreadthFirst/BreadthFirst";

export { SpriteComponent } from "./engine/Components/SpriteComponent";
export { ScaleElementOnClickComponent } from "./engine/Components/ScaleElementOnClickComponent";
export { GenericAnimationComponent } from "./engine/Components/GenericAnimationComponent";
export { DebugMonitorComponent } from "./engine/Components/DebugMonitorComponent";
export { AnimationComponent } from "./engine/Components/AnimationComponent";
export { ActivityViaViewportComponent } from "./engine/Components/ActivityViaViewportComponent";

// 3D components and systems
export {
  Mesh3DComponent,
  IMesh3DComponentOptions,
} from "./engine/Components/Mesh3DComponent";
export {
  Model3DComponent,
  IModel3DComponentOptions,
  IPlayAnimation3DOptions,
} from "./engine/Components/Model3DComponent";
export {
  Light3DComponent,
  TLight3DComponentOptions,
} from "./engine/Components/Light3DComponent";
export {
  Camera3DComponent,
  ICamera3DComponentOptions,
} from "./engine/Components/Camera3DComponent";
export {
  CameraController3DComponent,
  OrbitCameraComponent,
  TOrbitCameraComponentOptions,
  FPSCameraComponent,
  TFPSCameraComponentOptions,
} from "./engine/Components/CameraController3DComponent";
export {
  Sprite3DComponent,
  ISprite3DComponentOptions,
} from "./engine/Components/Sprite3DComponent";
export {
  BatchedMesh3DComponent,
  IBatchedMesh3DComponentOptions,
} from "./engine/Components/BatchedMesh3DComponent";
export {
  ParticleSystem3DComponent,
  IParticleSystem3DComponentOptions,
} from "./engine/Components/ParticleSystem3DComponent";
export { Node3DSystem } from "./engine/Systems/Node3DSystem";
export { Model3DSystem } from "./engine/Systems/Model3DSystem";
export { Camera3DSystem } from "./engine/Systems/Camera3DSystem";
export { CameraController3DSystem } from "./engine/Systems/CameraController3DSystem";
export { ParticleSystem3DSystem } from "./engine/Systems/ParticleSystem3DSystem";

// 3D geometry / material helpers
export {
  getGeometry3D,
  clearGeometry3DCache,
  TGeometry3DSpec,
  TPrimitive3DType,
} from "./engine/Render3D/Primitives3D";
export {
  createMaterial3D,
  ShaderMaterial3D,
  resolveMaterial3D,
  resolveTexture3D,
  TMaterial3DSpec,
  TTextureRef,
} from "./engine/Render3D/Materials3D";

export { IVector2 } from "./engine/Types/IVector2";
export { IVector3 } from "./engine/Types/IVector3";
export { AD_TYPE } from "./engine/Types/AdType";
export { EngineModes } from "./engine/Types/EngineModes";
export { FirebaseFeatures } from "./engine/Types/FirebaseFeatures";
export { InteractionEvent } from "./engine/Types/InteractionEvent";
export { IPlayerInfo } from "./engine/Types/IPlayerInfo";
export { MouseOverObject } from "./engine/Types/MouseOverObject";
export { MouseOverState } from "./engine/Types/MouseOverState";
export { PurchaseResult } from "./engine/Types/PurchaseResult";
export { TWhiskerConfig } from "./config/whiskerConfig";
export { LoaderType } from "./engine/Loaders/LoaderType";
export { IAssetDescriptor } from "./engine/Loaders/AssetDescriptor";
export {
  IEmbeddedAsset,
  isEmbeddedAsset,
  registerEmbeddedFiles,
} from "./engine/Loaders/EmbeddedAsset";

export { HelperFunctions } from "./engine/HelperFunctions";
export { buttonify } from "./engine/HelperFunctions/buttonify";
export {
  buttonify3D,
  IButtonify3DSettings,
} from "./engine/HelperFunctions/buttonify3D";
export { uid } from "./engine/HelperFunctions/uid";
export * as FullscreenFunctions from "./engine/HelperFunctions/fullscreenFunctions";
export {
  TWEENDirection,
  TWEENFunctions,
} from "./engine/HelperFunctions/TWEENFunctions";

export { DummySDK } from "./engine/PlatformSDKs/DummySDK";

// Services. Each is in a game's bundle only if the game imports it from here: the
// engine itself refers to none of them, so do not import them from engine code that
// every game runs.
export { PlatformSDK } from "./engine/PlatformSDKs/PlatformSDK";
export { CapacitorSDK } from "./engine/PlatformSDKs/CapacitorSDK";
export { BaseAnalytics } from "./engine/Analytics/BaseAnalytics";
export { GameAnalytics } from "./engine/Analytics/GameAnalytics";
export {
  FirebaseAnalytics,
  firebaseAnalytics,
} from "./engine/Analytics/FirebaseAnalytics";
export { FirebaseSingleton } from "./engine/FirebaseSingleton";
export { AudioSingleton, AUDIO_TYPES } from "./engine/AudioSingleton";

export { Easing } from "@tweenjs/tween.js";

// pixi stuff
export { Graphics } from "pixi.js";
export { Text } from "pixi.js";
export { TextStyle } from "pixi.js";
export { Sprite } from "pixi.js";
export { Container } from "pixi.js";
export { AnimatedSprite } from "pixi.js";
export { Spritesheet } from "pixi.js";
export { Texture } from "pixi.js";
export { Rectangle } from "pixi.js";
export { Matrix } from "pixi.js";
export { Point } from "pixi.js";
export { Color } from "pixi.js";
export * as Filters from "pixi-filters";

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
export { CubeTexture } from "pixi.js";

export * as Helpers from "./engine/HelperFunctions/index";
