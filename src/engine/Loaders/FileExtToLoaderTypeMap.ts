import { LoaderType } from "./LoaderType";

export const FileExtToLoaderTypeMap: { [key: string]: LoaderType } = {
    // "fbx": LoaderType.FBX,
    // "obj": LoaderType.OBJMTL,
    "gltf": LoaderType.MODEL,
    "glb": LoaderType.MODEL,
    "hdr": LoaderType.ENVIRONMENT,
    "cubemap": LoaderType.ENVIRONMENT,
    "json": LoaderType.JSON,
    "png": LoaderType.PIXI,
    "jpeg": LoaderType.PIXI,
    "jpg": LoaderType.PIXI,
};
