import { System } from "./System";

/**
 * Default system for 3D components that need no per-frame work (meshes, lights, cameras,
 * sprites, instanced batches). The component's own `onDestroy` releases its scene node.
 */
export class Node3DSystem extends System {}
