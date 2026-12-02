![WhiskerWeb Logo](http://slynch.xyz/images/whiskerweb_256.png)

# WhiskerWeb
A TypeScript ECS framework built on-top of PixiJS v8 for interactive 2D and 3D WebGPU/WebGL rendering or game development. Long live catto.

### Why use WhiskerWeb?
- **Flexibility**: WhiskerWeb extends PixiJS with ECS functionality as well as lots of other useful QoL features for developing on web, but you can happily ignore the ECS entirely and use PIXI directly.
- **Speed**: Utilising PIXI v8, WhiskerWeb was designed to make full use of cutting-edge WebGPU technology.
- **2D and 3D together**: 3D scenes (glTF models, lights, shadows, PBR materials) are built on the official [PixiJS 3D](https://github.com/pixijs/3d) and sit on the same stage as your 2D sprites and UI.
- **Ease of Use**: Simply install the module, instantiate the engine, and start making your game state!

### Dependencies

- Always-used dependencies:
  - [PixiJS v8](https://pixijs.io/) (8.23 or later)
  - [PixiJS 3D](https://github.com/pixijs/3d) (`@pixi/3d`, currently in open beta, so its API can still change between releases)
- Optional/treeshakeable dependencies:
  - [CapacitorJS](https://capacitorjs.com/)
  - [Firebase](https://firebase.google.com/)
  - [GameAnalytics](https://gameanalytics.com/)
  - [Pixi-Filters](https://pixijs.io/pixi-filters/docs/)
  - [Stats.js](https://github.com/mrdoob/stats.js)
  - [ESLint](https://eslint.org/)

## Getting started
Simply clone `Slynchy/whiskerweb-template` and initialize git submodules to get started.

Alternatively, you can install the module via npm:
```bash
npm install whiskerweb --save-dev
```

Or clone this repository and build it yourself:
```bash
git clone [this repo]
cd whiskerweb
npm ci
npm run build

npm link
```

Once you have the module installed, you can import the engine and start using it in your project:
```typescript
import { Engine, State } from "whiskerweb";

class MyGameState extends State {
  onAwake(): void {}
  onResize(): void {}
  onStep(): void {}
  preload(): void {}
  onDestroy(): void {}
}

async function main() {
  const engine = new Engine();
  await engine.init(
    new MyGameState(),
  );
}

main();
```

### Notes
- Do not install PIXI via npm; instead, import the PIXI exports from `whiskerweb` directly.
  - The same goes for PixiJS 3D: the common classes (`View3D`, `Mesh3D`, `Model3D`, `Material3D`, `Vector3`, ...) are exported by name, and the complete APIs are available as the `PIXI3D` (`@pixi/3d`) and `PIXI3DExtras` (`@pixi/3d/extras`) namespaces.
- `@pixi/3d` ships ES modules with a package `exports` map, so projects using TypeScript need TypeScript 5+ and `"moduleResolution": "bundler"`.
- `HelperFunctions` is a class of useful static functions for development, from older versions of the framework.
  - `Helpers` is the newer home for helper functions, and is a namespace for helper functions.

## 3D

Every `Scene` can hold 3D objects next to its 2D ones. The scene creates a 3D view the first time you use it, so 2D-only states pay nothing for it. The view is an ordinary Pixi display object at the bottom of the scene's stage, which means anything 2D you add (HUD, menus, text) draws over the 3D and receives the pointer first.

```typescript
import {
  Engine, GameObject3D, Light3DComponent, LoaderType, Mesh3DComponent,
  Model3DComponent, OrbitCameraComponent, State,
} from "whiskerweb";

class My3DState extends State {
  preload(engine: Engine): Promise<void> {
    // Models and environments load like any other asset
    return engine.loadAssets([
      { key: "robot", path: "models/robot.glb", type: LoaderType.MODEL },
      { key: "sky", path: "env/sky.hdr", type: LoaderType.ENVIRONMENT },
    ]);
  }

  onAwake(engine: Engine): void {
    // Lights the scene from every direction; `true` also draws it as the skybox
    this.scene.setEnvironment3D("sky", true);

    const sun = new GameObject3D("Sun");
    sun.addComponent(new Light3DComponent({ type: "directional", intensity: 3, castShadow: true }));
    sun.position.set(8, 14, 6);
    sun.lookAt({ x: 0, y: 0, z: 0 });
    this.scene.addObject(sun);

    const ground = new GameObject3D("Ground");
    ground.addComponent(new Mesh3DComponent({
      geometry: { type: "plane", width: 40, height: 40 },
      material: { baseColor: 0x7f8f6a, roughness: 0.95 },
      rotation: { x: -Math.PI / 2, y: 0, z: 0 }, // planes face +Z; lay it flat
    }));
    this.scene.addObject(ground);

    const robot = new GameObject3D("Robot");
    robot.addComponent(new Model3DComponent({
      source: "robot", fitHeight: 1.8, align: "floor", autoPlay: true,
    }));
    this.scene.addObject(robot);

    this.scene.camera3d.position.set(0, 4, 10);
    const rig = new GameObject3D("CameraRig");
    rig.addComponent(new OrbitCameraComponent({ target: { x: 0, y: 1, z: 0 } }));
    this.scene.addObject(rig);
  }

  onResize(): void {}
}
```

### 3D building blocks

| Class | What it does |
| --- | --- |
| `GameObject3D` | The 3D `GameObject`: a scene node with a full 3D transform that components attach to. Add it with `scene.addObject()` or parent it under another 3D node. |
| `Component3D` | Base class for your own 3D components (see below). |
| `Mesh3DComponent` | Draws a built-in shape (`"cube"`, `{ type: "sphere", radius: 2 }`, ...) or your own geometry, with a material given as an instance or as a plain object. |
| `Model3DComponent` | Shows a loaded glTF model and plays its animations: `play(name, { fade, loop, speed })`, `stop()`, `animationNames`, `paused`. `fitHeight` / `fitSize` / `align` size and place models that come in arbitrary units. |
| `Light3DComponent` | Directional, point, spot or ambient light, with shadows (`castShadow`). |
| `Camera3DComponent` | Makes its object the view's camera. The scene's built-in camera (`scene.camera3d`) takes over again when it is deactivated, destroyed or removed. |
| `OrbitCameraComponent`, `FPSCameraComponent` | Mouse / touch / keyboard control of the view's camera. |
| `Sprite3DComponent` | A textured billboard inside the 3D scene, which geometry can hide. |
| `BatchedMesh3DComponent` | Thousands of copies of a mesh from one node, in as little as one draw call. |
| `ParticleSystem3DComponent` | GPU-simulated particles (fire, smoke, sparks). |
| `buttonify3D` | `buttonify` for 3D objects: click, hover and drag with `ev.hit3D` telling you where the ray struck. |

On the scene: `scene.view3d` (the `View3D`, for tone mapping, fog, shadow quality and post-processing `passes`), `scene.stage3d` (the root for 3D content), `scene.camera3d`, `scene.createView3D(options)`, `scene.setEnvironment3D()`, `scene.hasView3D()` and `scene.destroyView3D()`.

On the engine: `getModel(key)`, `hasModel(key)`, `getEnvironment(key)`, `unloadAndDestroyAsset(key)`, `setResolution(value)` and `setMaxDevicePixelRatio(value)`. The config accepts `view3d` (defaults for every scene's view), `resolution`, `maxDevicePixelRatio`, `defaultCameraType`, `dracoDecoder` (to self-host the Draco decoder) and `rendererOptions`.

### Running well on phones

3D cost is mostly the number of pixels shaded, and phone screens are very dense (a `devicePixelRatio` of 2.5 to 3.5 is common) while their GPUs are modest. Three things keep that under control:

- **Give the page a viewport meta tag**: `<meta name="viewport" content="width=device-width, initial-scale=1.0">`. Without one a phone lays the page out about 980px wide, and the game then renders at several times the screen's real resolution. The engine warns in the console when the tag is missing.
- **Cap the canvas resolution** with the config's `maxDevicePixelRatio` (2 is a good value). This affects 2D and 3D alike. By default the canvas follows the screen's `devicePixelRatio`, which the engine reads itself (the config's old `devicePixelRatio` field is deprecated and no longer needed); set `resolution` to a number instead for a fixed value on every screen.
- **Cap the 3D resolution separately** with `maxResolution`, in the config's `view3d` or in `scene.createView3D({ maxResolution: 1.5 })`. The 3D scene is drawn at no more than that many texels per CSS pixel and scaled up, while 2D drawn over it (HUD, text) stays at the canvas's full sharpness. It can be changed at runtime through `scene.layer3d.maxResolution`.

`Helpers.isMobile()` tells you when you are on a phone or tablet, for choosing lighter settings: after resolution, the next most expensive things are post-processing effects such as bloom, then shadows (`shadowQuality`, the number of `cascades`, and how many objects cast them).

### Writing a 3D component

```typescript
import { Component3D, System } from "whiskerweb";

class SpinSystem extends System {
  public static onStep(_dt: number, component: SpinComponent): void {
    component.parent.rotation.y += component.speed * (ENGINE.getTicker().deltaMS / 1000);
  }
}

class SpinComponent extends Component3D {
  public static readonly id: string = "SpinComponent";
  protected static readonly _system: typeof System = SpinSystem;
  constructor(public speed: number = 1) { super(); }
}
```

### Things worth knowing
- **Forward is +Z.** Models face +Z, `lookAt` aims +Z at its target, and lights and cameras added through components shine / look along their object's +Z too. (Raw `@pixi/3d` lights and cameras look down -Z; the components turn their node so one rule covers everything.)
- **`rotation` and `quaternion` are two views of one orientation**, and whichever was written last wins. After `lookAt` (which writes the quaternion), turn an object with `quaternion.multiply(...)` rather than `rotation.y += ...`.
- **Sharing is what makes it fast.** Meshes that use the same geometry and the same kind of material are drawn together in one instanced call. Built-in shapes requested through `Mesh3DComponent` / `getGeometry3D` are shared automatically, and every model built from one loaded source shares its geometry, materials and textures.
- **Destroying a `GameObject3D` destroys its children and components**, but leaves geometry, materials and textures alone since they are usually shared. Materials a component built from a plain-object spec are destroyed with it; loaded assets are freed with `ENGINE.unloadAndDestroyAsset(key)`.
- **Animation, particles and camera controllers run on the engine's ticker**, so they pause with the engine and while their object is inactive (`isActive(false)`).
- **An HDR environment needs a filmic curve**: set `toneMapping: "aces"` (in the config's `view3d` or `scene.createView3D`) or bright areas clip to white.
- **Transparent textures need `alphaMode: "blend"` or `"mask"`** on their material; the default `"opaque"` draws transparent texels black.
- A `stepChildren = false` flag on a `GameObject3D` stops the scene looking for steppable objects beneath it, which is worth setting on the root of a very large static hierarchy.

### Project structure

* Assets - `./src/assets/**/*`
  * Contains required templates for the game (e.g. `index.html`, `main.css`, etc.)
* Config - `./src/config/whiskerConfig.ts`
  * Contains the interface for configuring the engine on initialization.
* Components - `./src/engine/Components/**/*`
  * Contains the base ECS components for the engine.
* Systems - `./src/engine/Systems/**/*`
  * Contains the base ECS systems for the engine.
* 3D - `./src/engine/GameObject3D.ts`, `./src/engine/Component3D.ts`, `./src/engine/Scene3DLayer.ts`, `./src/engine/Render3D/**/*`
  * The 3D game object and component base classes, the scene's 3D view, and the shared geometry / material helpers.
  * 3D components and systems live alongside the 2D ones, with `3D` in their names.
* Engine - `./src/engine/Engine.ts`
  * Contains the main engine class.
  * Globally accessible with `ENGINE`.
* Platform bindings - `./src/engine/PlatformSDKs.ts`
  * Contains the interface for platform-specific SDKs.
* Helpers/HelperFunctions - `./src/engine/HelperFunctions/**/*`
  * Contains all the helper functions for the framework.
* Savers - `./src/engine/Savers/**/*`
  * Contains the base classes for saving and loading game states to storage
  * (Currently only LocalStorageSaver)
* Types - `./src/engine/Types/**/*`
  * Contains the base types for the engine.
* Savers - `./src/engine/ModularPathFinding/**/*`
  * Some helper functions for pathfinding.

## Project terminology

* `Engine` - The main funnel for all framework functionality. This is passed as a reference to most `onSomething` functions.
* `GameObject` - Essentially a `Container` from PIXI, but can have components added to it. Prefabs should extend this.
* `GameObject3D` - The same idea in 3D: a `Container3D` from PixiJS 3D that can have (3D) components added to it.
* `Component` - A relatively-small class that contains as little logic as possible.
  * Preferably only holds data, but for abstracting PIXI, it's often unavoidable to require some logic to sync the component abstraction with the library implementation.
* `Scene` - A container for multiple GameObjects, 2D and 3D (e.g. `Level`, `WorldMap`)
* `State` - An abstraction beyond Scene to represent areas of a game (e.g. `Init`, `Game`, `MainMenu`)
  * **Note**: Adding a GameObject to an active scene of an active state will automatically call `onStep` every frame.
* "Step" - A single frame, handled by the framework abstracting `PIXI.Ticker`