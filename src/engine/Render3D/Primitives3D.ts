import {
  CapsuleGeometry,
  CapsuleGeometryOptions,
  ConeGeometry,
  ConeGeometryOptions,
  CubeGeometry,
  CubeGeometryOptions,
  CylinderGeometry,
  CylinderGeometryOptions,
  Geometry3D,
  IcosahedronGeometry,
  IcosahedronGeometryOptions,
  PlaneGeometry,
  PlaneGeometryOptions,
  SphereGeometry,
  SphereGeometryOptions,
  TorusGeometry,
  TorusGeometryOptions,
  TorusKnotGeometry,
  TorusKnotGeometryOptions,
} from "@pixi/3d";

interface IPrimitive3DOptions {
  cube: CubeGeometryOptions;
  sphere: SphereGeometryOptions;
  plane: PlaneGeometryOptions;
  cylinder: CylinderGeometryOptions;
  cone: ConeGeometryOptions;
  capsule: CapsuleGeometryOptions;
  torus: TorusGeometryOptions;
  torusKnot: TorusKnotGeometryOptions;
  icosahedron: IcosahedronGeometryOptions;
}

export type TPrimitive3DType = keyof IPrimitive3DOptions;

/**
 * A built-in shape, by name (`"cube"`) or with options
 * (`{ type: "sphere", radius: 2 }`). Options are the matching `@pixi/3d` geometry
 * options; anything left out uses that geometry's default.
 */
export type TGeometry3DSpec =
  | TPrimitive3DType
  | {
      [K in TPrimitive3DType]: { type: K } & Partial<IPrimitive3DOptions[K]>;
    }[TPrimitive3DType];

const constructors: {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [K in TPrimitive3DType]: new (options?: any) => Geometry3D;
} = {
  cube: CubeGeometry,
  sphere: SphereGeometry,
  plane: PlaneGeometry,
  cylinder: CylinderGeometry,
  cone: ConeGeometry,
  capsule: CapsuleGeometry,
  torus: TorusGeometry,
  torusKnot: TorusKnotGeometry,
  icosahedron: IcosahedronGeometry,
};

const cache: Map<string, Geometry3D> = new Map();

/**
 * Builds a cache key from a spec, or null when the spec holds values (typed arrays,
 * buffers) that can't be compared cheaply and so shouldn't be shared
 */
function cacheKeyFor(type: string, options: Record<string, unknown>): string {
  const keys = Object.keys(options).sort();
  let key = type;
  for (const k of keys) {
    if (k === "type") continue;
    const value = options[k];
    if (value === undefined) continue;
    const kind = typeof value;
    if (kind !== "number" && kind !== "boolean" && kind !== "string") {
      return null;
    }
    key += `|${k}=${value}`;
  }
  return key;
}

function isDestroyed(geometry: Geometry3D): boolean {
  // Pixi nulls a geometry's attributes when it is destroyed
  return !geometry.attributes;
}

/**
 * Returns the geometry for a spec, building it on first use and sharing it afterwards.
 *
 * Sharing is what lets the renderer batch: separate meshes that use the same geometry
 * (and the same kind of material) are drawn together in one instanced call, so a
 * thousand `{ geometry: "cube" }` meshes cost one draw rather than a thousand.
 *
 * Shared geometries are never destroyed by the components that use them; call
 * `clearGeometry3DCache(true)` to release them, e.g. between levels.
 * @param spec A primitive spec, or an existing `Geometry3D`, which is returned as is
 */
export function getGeometry3D(spec: TGeometry3DSpec | Geometry3D): Geometry3D {
  if (spec instanceof Geometry3D) return spec;
  const type: TPrimitive3DType = typeof spec === "string" ? spec : spec.type;
  const options: Record<string, unknown> =
    typeof spec === "string" ? {} : (spec as Record<string, unknown>);
  const ctor = constructors[type];
  if (!ctor) {
    throw new Error(`Unknown 3D primitive type "${type}"`);
  }
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { type: _type, ...geometryOptions } = options;
  const key = cacheKeyFor(type, options);
  if (key === null) return new ctor(geometryOptions);
  let geometry = cache.get(key);
  if (!geometry || isDestroyed(geometry)) {
    geometry = new ctor(geometryOptions);
    cache.set(key, geometry);
  }
  return geometry;
}

/**
 * Forgets every shared primitive geometry
 * @param _destroy Also destroy them, freeing their GPU buffers. Only do this once no
 * mesh still uses them.
 */
export function clearGeometry3DCache(_destroy: boolean = false): void {
  if (_destroy) {
    cache.forEach((geometry) => {
      if (!isDestroyed(geometry)) geometry.destroy(true);
    });
  }
  cache.clear();
}
