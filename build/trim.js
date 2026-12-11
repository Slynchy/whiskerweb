// An esbuild plugin that leaves the parts of pixi.js and @pixi/3d a game does not use
// out of its bundle, and fails the build when the game uses something it left out.
//
//   const { trimLibraries } = require(path.join(frameworkRoot, "build", "trim.js"));
//   esbuild.build({ ..., plugins: [trimLibraries({ renderer: "webgl", drop: ["filters"] })] });
//
// Both libraries load their rendering backends and optional systems in a way a bundler
// cannot see through: every backend is fetched "on demand", which in a single-file
// build means every backend is included. Tree shaking never removes them. This plugin
// replaces the modules that pull them in with empty ones.
//
// Options:
//
//   renderer  "auto" (default)  keep everything: WebGPU where the browser has it, then
//                               WebGL, then the 2D canvas.
//             "webgl"           WebGL only. Removes the WebGPU backend of both
//                               libraries and Pixi's 2D-canvas renderer (which cannot
//                               draw 3D anyway). The game then runs on WebGL in every
//                               browser.
//
//   drop      Optional Pixi systems to leave out:
//               "accessibility"  screen-reader overlay for interactive objects
//               "dom"            DOMContainer (HTML elements placed in the scene)
//               "filters"        every filter (`container.filters`, blur, colour
//                                matrix, pixi-filters) and with them sprite masks
//                                (`sprite.mask = anotherSprite`). Masks drawn with
//                                Graphics do not need filters and keep working.
//               "meshopt"        the decoder for models compressed with meshopt
//                                (EXT_ / KHR_meshopt_compression). Models without that
//                                compression, and ones packed by build/embed.js, do
//                                not need it.
//
//   forbid    Packages that must not be in the bundle at all, e.g.
//             ["firebase", "@firebase", "gameanalytics"] for a build that may make no
//             network calls. Nothing is removed: the build fails, naming who imports it.
//
// Using something that was left out is a build error, not a surprise at run time:
//   - a filter of any kind, a DOMContainer or the WebGPU renderer named in the game's
//     code is found because its class ends up in the bundle;
//   - `accessible...` properties and `renderType: "webgpu"` are found by reading the
//     game's source;
//   - a meshopt-compressed model is found by reading the models in the bundle (one
//     fetched by address when the game runs is not seen, and fails when it is loaded).
// The one thing a build cannot see is a sprite used as a mask with "filters" dropped:
// that stops with an error saying so when the masked object is first drawn.
//
// What each choice removes is tied to how the two libraries lay out their files, so it
// is tied to the versions the framework pins. When a rule no longer finds its module
// (after a library update) the build says so instead of silently trimming nothing.
//
// The same trimming and the same checks apply to development and production builds.

const fs = require("fs");
const path = require("path");

const NAMESPACE = "whiskerweb-trim";

/** A stand-in for a renderer class that was left out: clear about why it cannot be made */
const missingRenderer = (name, why) =>
  `export class ${name} { constructor() { throw new Error(${JSON.stringify(why)}); } }`;

const EMPTY = "export {};";

const SPRITE_MASK_ERROR =
  'A sprite is being used as a mask, which needs filters, and this build left them out (trimLibraries drop: ["filters"]). Draw the mask with Graphics, or keep filters.';

/**
 * Pixi's pipe for sprite masks, which works through a filter. This stand-in keeps the
 * renderer's list of pipes whole and explains itself if a sprite mask turns up.
 * It is loaded in the folder of the module it replaces, so the import below resolves.
 */
const ALPHA_MASK_PIPE = `
import { ExtensionType } from "../../../extensions/Extensions.mjs";
export class AlphaMaskPipe {
  push() { throw new Error(${JSON.stringify(SPRITE_MASK_ERROR)}); }
  pop() {}
  execute() {}
  destroy() {}
}
AlphaMaskPipe.extension = {
  type: [ExtensionType.WebGLPipes, ExtensionType.WebGPUPipes, ExtensionType.CanvasPipes],
  name: "alphaMask",
};
`;

const MESHOPT_ERROR =
  'This model is compressed with meshopt, and this build left the decoder out (trimLibraries drop: ["meshopt"]). Keep the decoder, or export the model without meshopt compression.';

/** Does this model file (.glb or .gltf) say it needs the meshopt decoder? */
function usesMeshopt(bytes) {
  let text;
  if (bytes.length >= 20 && bytes.readUInt32LE(0) === 0x46546c67) {
    text = bytes.toString("utf8", 20, 20 + bytes.readUInt32LE(12));
  } else {
    text = bytes.toString("utf8");
  }
  try {
    const used = JSON.parse(text).extensionsUsed || [];
    return used.includes("EXT_meshopt_compression") || used.includes("KHR_meshopt_compression");
  } catch (err) {
    return false;
  }
}

// A choice is made of:
//   stubs    modules to replace. `package` is whose file imports it, `specifier` what
//            that import is written as, `dynamicOnly` whether only `import()` calls are
//            replaced, `inPlace` whether the replacement has imports of its own to
//            resolve from the original's folder.
//   classes  library modules that are in the bundle only if the game uses what was
//            dropped: finding one is an error. `hint` finds the lines to point at.
//   source   patterns in the game's own source that use what was dropped.
//   assets   (optional) bundled asset files that need what was dropped.

const RENDERERS = {
  webgl: {
    option: 'renderer: "webgl"',
    stubs: [
      {
        name: "pixi.js WebGPU renderer",
        package: "pixi.js",
        specifier: /(^|\/)gpu\/WebGPURenderer\.m?js$/,
        dynamicOnly: true,
        contents: missingRenderer(
          "WebGPURenderer",
          'WebGPU was left out of this build (trimLibraries renderer: "webgl")',
        ),
      },
      {
        name: "pixi.js canvas renderer",
        package: "pixi.js",
        specifier: /(^|\/)canvas\/CanvasRenderer\.m?js$/,
        dynamicOnly: true,
        contents: missingRenderer(
          "CanvasRenderer",
          'This game needs WebGL, which this browser does not provide (the 2D-canvas renderer was left out of this build: trimLibraries renderer: "webgl")',
        ),
      },
      {
        // Answers "no" for every browser, so the WebGPU renderer is never asked for
        name: "pixi.js WebGPU detection",
        package: "pixi.js",
        specifier: /(^|\/)isWebGPUSupported\.m?js$/,
        dynamicOnly: false,
        contents: "export async function isWebGPUSupported() { return false; }",
      },
      {
        name: "@pixi/3d WebGPU backend",
        package: "@pixi/3d",
        specifier: /(^|\/)core\/gpu\/init\.m?js$/,
        dynamicOnly: true,
        contents: EMPTY,
      },
    ],
    classes: [
      {
        file: /\/node_modules\/pixi\.js\/lib\/rendering\/renderers\/gpu\/WebGPURenderer\.m?js$/,
        what: "the WebGPU renderer is named in the game's code",
        hint: /\bWebGPURenderer\b/,
      },
    ],
    source: [
      {
        pattern: /\brenderType\s*:\s*["'`]webgpu["'`]/,
        what: 'the config asks for `renderType: "webgpu"`',
        // The framework's own default. It is harmless here: WebGPU detection is
        // stubbed to "no", so the engine falls back to WebGL
        except: /[\\/]src[\\/]config[\\/]whiskerConfig\.ts$/,
      },
    ],
  },
};

const DROPS = {
  accessibility: {
    option: 'drop: ["accessibility"]',
    stubs: [
      {
        name: "pixi.js accessibility",
        package: "pixi.js",
        specifier: /(^|\/)accessibility\/init\.m?js$/,
        dynamicOnly: false,
        contents: EMPTY,
      },
    ],
    classes: [],
    source: [
      {
        pattern: /\baccessible(Title|Hint|Text|Type|Children|PointerEvents)?\s*[:=](?!=)/,
        what: "an `accessible...` property is set, which only the accessibility system reads",
      },
    ],
  },
  dom: {
    option: 'drop: ["dom"]',
    stubs: [
      {
        name: "pixi.js DOM containers",
        package: "pixi.js",
        specifier: /(^|\/)dom\/init\.m?js$/,
        dynamicOnly: false,
        contents: EMPTY,
      },
    ],
    classes: [
      {
        file: /\/node_modules\/pixi\.js\/lib\/dom\/DOMContainer\.m?js$/,
        what: "a DOMContainer is used",
        hint: /\bDOMContainer\b/,
      },
    ],
    source: [],
  },
  filters: {
    option: 'drop: ["filters"]',
    stubs: [
      {
        name: "pixi.js filters",
        package: "pixi.js",
        specifier: /(^|\/)filters\/init\.m?js$/,
        dynamicOnly: false,
        contents: EMPTY,
      },
      {
        name: "pixi.js sprite masks",
        package: "pixi.js",
        specifier: /(^|\/)mask\/alpha\/AlphaMaskPipe\.m?js$/,
        dynamicOnly: false,
        inPlace: true,
        contents: ALPHA_MASK_PIPE,
      },
    ],
    classes: [
      {
        // Every filter, Pixi's own, pixi-filters' and a game's, extends this class
        file: /\/node_modules\/pixi\.js\/lib\/filters\/Filter\.m?js$/,
        what: "a filter is used",
        hint: /\b\w*Filter\b|\bFilters\.\w|\.filters\s*=[^=]|\bfilters\s*:\s*\[/,
      },
    ],
    source: [],
  },
  meshopt: {
    option: 'drop: ["meshopt"]',
    stubs: [
      {
        // Asked for only when a model that needs it is loaded; fails that load clearly
        name: "meshopt decoder",
        package: "@pixi/3d",
        specifier: /^meshoptimizer\/decoder$/,
        dynamicOnly: true,
        contents: `export const MeshoptDecoder = { get ready() { throw new Error(${JSON.stringify(MESHOPT_ERROR)}); } };`,
      },
    ],
    classes: [],
    source: [],
    assets: [
      {
        file: /\.(glb|gltf)$/i,
        uses: usesMeshopt,
        what: "is compressed with meshopt",
      },
    ],
  },
};

/**
 * Packages the framework re-exports whose modules do nothing when imported, but whose
 * package.json does not say so, which makes a bundler keep all of them whether or not
 * the game uses any. Telling it lets an unused one drop out; a used one is unaffected.
 * Always applied: there is nothing to choose.
 *   pixi-filters: classes and shader source only (about 180 KB minified)
 */
const SIDE_EFFECT_FREE = [/^pixi-filters$/];

/** Marks this plugin's own lookups, so they are not intercepted again */
const OWN_LOOKUP = { whiskerwebTrim: true };

const posix = (file) => file.split("\\").join("/");

/** Is this one of the game's (or the framework's) own source files? */
const isOwnSource = (file) =>
  !file.includes(":") &&
  // esbuild names files relative to the working folder, so a package installed in the
  // project itself starts with "node_modules/"
  !/(^|\/)node_modules\//.test(posix(file)) &&
  /\.(tsx?|jsx?|mjs|cjs)$/.test(file);

/**
 * Where `pattern` occurs in the given source files, as esbuild message locations.
 * Lines that are only a comment are skipped.
 */
function findInSource(files, pattern, limit) {
  const found = [];
  for (const file of files) {
    let text;
    try {
      text = fs.readFileSync(file, "utf8");
    } catch (err) {
      continue;
    }
    const lines = text.split(/\r?\n/);
    for (let index = 0; index < lines.length && found.length < limit; index++) {
      const line = lines[index];
      if (/^\s*(\/\/|\*|\/\*)/.test(line)) continue;
      const match = pattern.exec(line);
      if (!match) continue;
      found.push({
        file,
        line: index + 1,
        column: match.index,
        length: match[0].length,
        lineText: line,
      });
    }
    if (found.length >= limit) break;
  }
  return found;
}

/**
 * @param {{ renderer?: "auto" | "webgl", drop?: string[], forbid?: string[] }} [options]
 * @returns An esbuild plugin
 */
function trimLibraries(options = {}) {
  const renderer = options.renderer || "auto";
  const drop = options.drop || [];
  const forbid = options.forbid || [];
  if (renderer !== "auto" && !RENDERERS[renderer]) {
    throw new Error(`trimLibraries: unknown renderer "${renderer}" (use "auto" or "webgl")`);
  }
  for (const name of drop) {
    if (!DROPS[name]) {
      throw new Error(
        `trimLibraries: unknown entry "${name}" in drop (known: ${Object.keys(DROPS).join(", ")})`,
      );
    }
  }
  const choices = [
    ...(RENDERERS[renderer] ? [RENDERERS[renderer]] : []),
    ...drop.map((name) => DROPS[name]),
  ];
  const stubs = choices.flatMap((choice) => choice.stubs);

  return {
    name: "whiskerweb-trim",
    setup(build) {
      for (const filter of SIDE_EFFECT_FREE) {
        build.onResolve({ filter }, async (args) => {
          if (args.pluginData === OWN_LOOKUP) return undefined;
          const found = await build.resolve(args.path, {
            resolveDir: args.resolveDir,
            importer: args.importer,
            kind: args.kind,
            pluginData: OWN_LOOKUP,
          });
          // Not found, or already replaced by another plugin (a stub): leave it be
          if (found.errors.length > 0 || found.namespace !== "file") return undefined;
          return { path: found.path, external: found.external, sideEffects: false };
        });
      }

      if (choices.length === 0 && forbid.length === 0) return;
      // The checks below read what ended up in the bundle
      build.initialOptions.metafile = true;

      const matched = new Set();
      let reported = false;

      for (const stub of stubs) {
        const inPackage = `/node_modules/${stub.package}/`;
        build.onResolve({ filter: stub.specifier }, (args) => {
          if (stub.dynamicOnly && args.kind !== "dynamic-import") return undefined;
          if (!posix(args.importer).includes(inPackage)) return undefined;
          matched.add(stub);
          return {
            path: stub.name,
            namespace: NAMESPACE,
            pluginData: {
              stub,
              // The folder of the module being replaced
              dir: path.dirname(path.resolve(args.resolveDir, args.path)),
            },
          };
        });
      }
      build.onLoad({ filter: /.*/, namespace: NAMESPACE }, (args) => ({
        contents: args.pluginData.stub.contents,
        loader: "js",
        resolveDir: args.pluginData.stub.inPlace ? args.pluginData.dir : undefined,
      }));

      build.onEnd((result) => {
        const warnings = [];
        const errors = [];

        // A stub that found nothing means the library moved its files: say so, once
        if (!reported) {
          reported = true;
          for (const stub of stubs) {
            if (matched.has(stub)) continue;
            warnings.push({
              text:
                `trimLibraries: found nothing to remove for "${stub.name}". ` +
                `${stub.package} may have changed its layout; update build/trim.js in whiskerweb.`,
            });
          }
        }

        // Nothing to check when the build itself failed
        if (!result.metafile || result.errors.length > 0) return { warnings };

        const root = build.initialOptions.absWorkingDir || process.cwd();
        // Every file with code in the output, as esbuild names it, and as a full path
        const bundled = new Map();
        for (const output of Object.values(result.metafile.outputs)) {
          for (const [file, info] of Object.entries(output.inputs)) {
            if (info.bytesInOutput > 0) bundled.set(file, path.resolve(root, file));
          }
        }
        const ownSource = [...bundled.entries()]
          .filter(([file]) => isOwnSource(file))
          .map(([, full]) => full);
        const relative = (location) => ({
          ...location,
          file: posix(path.relative(root, location.file)),
        });

        for (const choice of choices) {
          for (const used of choice.classes) {
            const hit = [...bundled.values()].some((full) => used.file.test(posix(full)));
            if (!hit) continue;
            const where = findInSource(ownSource, used.hint, 5).map(relative);
            errors.push({
              text: `${used.what}, but this build leaves that out (trimLibraries ${choice.option})`,
              location: where[0],
              notes: [
                ...where.slice(1).map((location) => ({ text: "also here", location })),
                {
                  text:
                    where.length > 0
                      ? "Remove the use, or keep the feature by changing the trimLibraries options."
                      : "The use was not found in the game's own source; it may come from a package the game imports.",
                },
              ],
            });
          }
          for (const used of choice.source) {
            const files = used.except
              ? ownSource.filter((file) => !used.except.test(file))
              : ownSource;
            for (const location of findInSource(files, used.pattern, 5).map(relative)) {
              errors.push({
                text: `${used.what}, but this build leaves that out (trimLibraries ${choice.option})`,
                location,
              });
            }
          }
          for (const used of choice.assets || []) {
            for (const [file, full] of bundled) {
              if (!used.file.test(file)) continue;
              let bytes;
              try {
                bytes = fs.readFileSync(full);
              } catch (err) {
                continue;
              }
              if (!used.uses(bytes)) continue;
              errors.push({
                text: `${posix(file)} ${used.what}, but this build leaves that out (trimLibraries ${choice.option})`,
              });
            }
          }
        }

        for (const name of forbid) {
          const inPackage = `/node_modules/${name}/`;
          // esbuild names files relative to the working folder: a package installed
          // in the project itself starts with "node_modules/", without the slash
          const inside = (file) => `/${posix(file)}`.includes(inPackage);
          const files = [...bundled.keys()].filter(inside);
          if (files.length === 0) continue;
          // Who brings it in: files outside the package that import a file inside it
          const importers = new Set();
          for (const [file, info] of Object.entries(result.metafile.inputs)) {
            if (inside(file) || !bundled.has(file)) continue;
            if (info.imports.some((imported) => inside(imported.path))) {
              importers.add(posix(file));
            }
          }
          errors.push({
            text: `"${name}" is in the bundle (${files.length} files), and this build forbids it (trimLibraries forbid)`,
            notes: [...importers].slice(0, 5).map((file) => ({ text: `imported by ${file}` })),
          });
        }

        return { errors, warnings };
      });
    },
  };
}

module.exports = { trimLibraries };
