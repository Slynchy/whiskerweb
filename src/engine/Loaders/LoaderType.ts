export enum LoaderType {
    // OBJ = "obj",
    // OBJMTL = "obj/mtl",
    // FBX = "fbx",
    /**
     * Anything Pixi's `Assets` can load: textures, spritesheets, fonts, and (because
     * the 3D parsers register with `Assets`) models and environments too
     */
    PIXI = "pixi",
    /**
     * A glTF 2.0 model (`.glb` or `.gltf`); read it back with `ENGINE.getModel(key)`
     */
    MODEL = "model",
    /**
     * A 3D environment / skybox (`.hdr` panorama or `.cubemap`); read it back with
     * `ENGINE.getEnvironment(key)`
     */
    ENVIRONMENT = "environment",
    WASM = "wasm",
    JSON = "json"
}
