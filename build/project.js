// Builds a game made on whiskerweb with esbuild. This is the part of a project's
// esbuild.config.js that is the same in every project; the project keeps its settings.
//
// With whiskerweb installed from npm (it is used as built, like any other package):
//
//   const { createProject } = require("whiskerweb/build/project.js");
//
//   const project = createProject({ root: __dirname, /* settings */ });
//   module.exports = project;
//   if (require.main === module) project.run();
//
// With a checkout of whiskerweb (a git submodule, or a folder beside the project), which
// is compiled from its TypeScript source as part of the game, so that edits to the
// framework show up on the next rebuild. The template's whiskerweb.paths.js finds it:
//
//   const path = require("path");
//   const framework = require("./whiskerweb.paths");
//   const { createProject } = require(path.join(framework.root, "build", "project.js"));
//
//   const project = createProject({ root: __dirname, framework, /* settings */ });
//
// What `run` does, from the command line it is given:
//
//   node esbuild.config.js                production build into dist/ (minified):
//                                         bundle.js, index.html and the assets folder
//   node esbuild.config.js --single-file  production build as ONE file, dist/index.html,
//                                         as playable-ad networks ask for: the script is
//                                         inlined into the page and the assets are
//                                         carried inside the script
//   node esbuild.config.js --serve        development: rebuild on change, serve .dev/
//                                         on the first free port, reload the browser
//   node esbuild.config.js --analyze [package] [depth]
//                                         what the minified script is made of, by
//                                         package, or by folder inside one package
//   node esbuild.config.js --manifest     write the asset manifest (build/manifest.js)
//
// Development and production write to different folders, so a running dev server never
// overwrites a finished build, and a build never pulls the files out from under a
// running dev server.
//
// Settings (only `root` is required):
//
//   root        the project's folder
//   framework   where a checkout of whiskerweb is, to compile it from source:
//               { root, entry, src, nodeModules, assertDependenciesInstalled }, which
//               is what the template's whiskerweb.paths.js exports. Left out (or with
//               no `src`), "whiskerweb" is the installed package.
//   entry       the game's entry point. Default "src/index.ts".
//   html        the page. It must load the script with <script src="bundle.js"></script>.
//               Default "src/index.html".
//   assets      the folder of files the game loads by path (`path: "models/fox.glb"`).
//               It is copied beside the script, and in a single-file build every file
//               in it is embedded instead. `null` for a game that imports all of its
//               assets. Default "src/assets".
//   port        the dev server's first choice of port (PORT overrides it). Default 8080.
//   singleFile  true to make every production build a single file, without the flag.
//   maxBytes    the largest a single-file build may be; a larger one fails the build.
//   trim        options for build/trim.js: what to leave out of pixi.js and @pixi/3d.
//   models      how finely build/embed.js keeps the vertex data of embedded models.
//   manifest    { out, folders, assets? } for build/manifest.js.
//   esbuild     further esbuild options, laid over the ones made here.
//
// Assets reach the game in two ways, and both work in every kind of build:
//   - imported by name (`import fox from "../assets/models/fox.glb"`): embedded in the
//     script, and only if the game uses it. The way to keep a playable small.
//   - loaded by path from the assets folder: fetched when the game runs, or, in a
//     single-file build, embedded, all of them, used or not. Only what goes through
//     `ENGINE.loadAssets` is found there; a file that pulls in others by their address
//     (a .gltf with separate buffers, a sprite sheet and its image) cannot work from
//     inside one file.

const fs = require("fs");
const path = require("path");
const { trimLibraries } = require("./trim.js");
const { embedAssets, listFolder, TYPES, FOLDER_MODULE } = require("./embed.js");
const { writeAssetManifest } = require("./manifest.js");

// Reloads the page after each rebuild; only added to the page by the dev server
const LIVE_RELOAD =
  '<script>new EventSource("/esbuild").addEventListener("change", () => location.reload());</script>';

/** How many ports are tried, counting up from the first, when it is taken */
const PORT_TRIES = 10;

/** The tag in the page that a single-file build replaces with the script itself */
const BUNDLE_TAG = /<script\s+src=(["'])bundle\.js\1\s*>\s*<\/script>/i;

const SINGLE_FILE_ENTRY = "whiskerweb-single-file-entry";

const SETTINGS = [
  "root",
  "framework",
  "entry",
  "html",
  "assets",
  "port",
  "singleFile",
  "maxBytes",
  "trim",
  "models",
  "manifest",
  "esbuild",
];

const FLAGS = ["--serve", "--single-file", "--analyze", "--manifest"];

const megabytes = (bytes) => `${(bytes / 1024 / 1024).toFixed(2)} MB`;

/**
 * Resolves "whiskerweb" to the framework's TypeScript source, so it is compiled as part
 * of the game. Its optional entry points ("whiskerweb/firebase", "whiskerweb/capacitor",
 * "whiskerweb/gameanalytics", "whiskerweb/filters") and deep imports written against the
 * built package ("whiskerweb/dist/engine/...") are pointed at the matching source file.
 */
function frameworkSource(framework) {
  return {
    name: "whiskerweb-source",
    setup(build) {
      build.onResolve({ filter: /^whiskerweb$/ }, () => ({ path: framework.entry }));
      build.onResolve({ filter: /^whiskerweb\/[\w-]+$/ }, (args) =>
        build.resolve("./" + args.path.slice("whiskerweb/".length), {
          resolveDir: framework.src,
          kind: args.kind,
        }),
      );
      build.onResolve({ filter: /^whiskerweb\/dist\// }, (args) =>
        build.resolve("./" + args.path.slice("whiskerweb/dist/".length), {
          resolveDir: framework.src,
          kind: args.kind,
        }),
      );
    },
  };
}

/**
 * The entry point of a single-file build: the files of the assets folder are handed to
 * the engine, and only then does the game's own entry point run.
 */
function singleFileEntry(entry, resolveDir) {
  return {
    name: "whiskerweb-single-file",
    setup(build) {
      build.onResolve({ filter: new RegExp(`^${SINGLE_FILE_ENTRY}$`) }, () => ({
        path: SINGLE_FILE_ENTRY,
        namespace: "whiskerweb-single-file",
      }));
      build.onLoad({ filter: /.*/, namespace: "whiskerweb-single-file" }, () => ({
        contents: `import ${JSON.stringify(FOLDER_MODULE)};\nimport ${JSON.stringify(entry)};\n`,
        loader: "js",
        resolveDir,
      }));
    },
  };
}

/**
 * Copies files from one folder to another, skipping any that are already up to date
 * (same size and modification time), so repeat runs cost almost nothing
 */
function syncDir(from, to) {
  if (!fs.existsSync(from)) return;
  fs.mkdirSync(to, { recursive: true });
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const source = path.join(from, entry.name);
    const target = path.join(to, entry.name);
    if (entry.isDirectory()) {
      syncDir(source, target);
      continue;
    }
    const stat = fs.statSync(source);
    const existing = fs.existsSync(target) ? fs.statSync(target) : null;
    if (existing && existing.size === stat.size && existing.mtimeMs === stat.mtimeMs) {
      continue;
    }
    fs.copyFileSync(source, target);
    fs.utimesSync(target, stat.atime, stat.mtime);
  }
}

/**
 * Serves a folder on the first free port from `first` up, so that a second dev server
 * (another checkout, or a tool previewing the same project) starts beside the first
 * instead of failing. A port given through PORT is used as it is, or not at all.
 * @returns The port it is serving on
 */
async function serveOnFreePort(ctx, servedir, first) {
  const fixed = Number(process.env.PORT) || 0;
  const candidates = fixed
    ? [fixed]
    : Array.from({ length: PORT_TRIES }, (_, index) => first + index);
  let failure = null;
  for (const candidate of candidates) {
    try {
      const served = await ctx.serve({ servedir, port: candidate });
      if (candidate !== candidates[0]) {
        console.log(`\n  Port ${candidates[0]} is in use: serving on ${served.port} instead.\n`);
      }
      return served.port;
    } catch (err) {
      failure = err;
    }
  }
  throw failure;
}

/**
 * @param {object} settings See the top of this file
 * @returns {{ options: Function, run: Function }}
 */
function createProject(settings) {
  for (const key of Object.keys(settings)) {
    if (!SETTINGS.includes(key)) {
      throw new Error(`createProject: unknown setting "${key}" (known: ${SETTINGS.join(", ")})`);
    }
  }
  const { root } = settings;
  if (!root) throw new Error("createProject: `root` is required");
  // Without a checkout to compile, the framework is the package this file is part of
  const framework = settings.framework || { root: path.resolve(__dirname, "..") };
  const fromSource = Boolean(framework.src);
  const at = (relative) => path.resolve(root, relative);
  const entry = at(settings.entry || "src/index.ts");
  const htmlSource = at(settings.html || "src/index.html");
  const assetsDir =
    settings.assets === null || settings.assets === false
      ? null
      : at(settings.assets || "src/assets");
  const firstPort = settings.port || 8080;
  const trim = settings.trim || {};
  const shown = (file) => path.relative(root, file).split(path.sep).join("/");

  // The project's own esbuild, so that it is the project that chooses the version
  let esbuildModule = null;
  const esbuild = () => {
    if (!esbuildModule) {
      esbuildModule = require(require.resolve("esbuild", { paths: [root, framework.root] }));
    }
    return esbuildModule;
  };

  /**
   * The esbuild options of a build.
   * @param {{ serve?: boolean, singleFile?: boolean }} [mode]
   */
  function options({ serve = false, singleFile = false } = {}) {
    const plugins = [
      ...(fromSource ? [frameworkSource(framework)] : []),
      trimLibraries(trim),
      embedAssets({
        models: settings.models,
        folder: singleFile ? { dir: assetsDir } : undefined,
      }),
    ];
    if (singleFile) plugins.push(singleFileEntry(entry, root));
    return {
      entryPoints: { bundle: singleFile ? SINGLE_FILE_ENTRY : entry },
      outdir: at(serve ? ".dev" : "dist"),
      bundle: true,
      // One self-contained script: a single request, it also runs from file:// and
      // inside app webviews, where ES module scripts can be refused, and it can be
      // inlined into the page. The alternative is `format: "esm"` + `splitting: true`
      // (and type="module" on the script tag), which loads rarely-used code on demand;
      // measured on the template it saves about 70 KB of 2 MB and costs around 25
      // extra requests.
      format: "iife",
      platform: "browser",
      target: "es2020",
      // One tsconfig for the game and the framework source alike
      tsconfig: at("tsconfig.json"),
      plugins,
      // Lets game code import the framework's own dependencies (pixi.js and friends)
      // from the framework's node_modules, so there is only ever one copy of each
      nodePaths: framework.nodeModules ? [framework.nodeModules] : [],
      define: {
        "process.env.NODE_ENV": serve ? '"development"' : '"production"',
        // Node's name for the global object, which webpack used to provide and some
        // packages still expect in the browser
        global: "globalThis",
      },
      // A separate .map file, so only a browser with dev tools open downloads it (it
      // is several times the size of the code, which matters when testing on a phone)
      sourcemap: serve ? "linked" : false,
      minify: !serve,
      legalComments: "none",
      logLevel: "info",
      ...(settings.esbuild || {}),
    };
  }

  /** Writes the page into a build's folder; with `script`, the script is inlined */
  function writeHtml(outdir, { serve = false, script } = {}) {
    fs.mkdirSync(outdir, { recursive: true });
    let html = fs.readFileSync(htmlSource, "utf8");
    if (script !== undefined) {
      if (!BUNDLE_TAG.test(html)) {
        throw new Error(
          `${shown(htmlSource)} has no <script src="bundle.js"></script> for a single-file build to replace with the script`,
        );
      }
      // A closing script tag inside the code would end the inline script early
      const safe = script.replace(/<\/script/gi, "<\\/script");
      // A function replacement, so `$` sequences in the code are not interpreted
      html = html.replace(BUNDLE_TAG, () => `<script>${safe}</script>`);
    }
    if (serve) html = html.replace("</body>", `${LIVE_RELOAD}\n</body>`);
    const file = path.join(outdir, "index.html");
    fs.writeFileSync(file, html);
    return file;
  }

  /** Puts the page and the assets folder next to the script */
  function copyStatic(outdir, serve) {
    writeHtml(outdir, { serve });
    if (assetsDir) syncDir(assetsDir, path.join(outdir, "assets"));
  }

  async function build(singleFile) {
    const outdir = at("dist");
    // Start from an empty folder, so nothing lingers from earlier builds
    fs.rmSync(outdir, { recursive: true, force: true });
    if (!singleFile) {
      copyStatic(outdir, false);
      await esbuild().build(options());
      return;
    }

    const result = await esbuild().build({ ...options({ singleFile: true }), write: false });
    const script = result.outputFiles.find((file) => file.path.endsWith(".js")).text;
    const file = writeHtml(outdir, { script });
    const bytes = fs.statSync(file).size;
    const limit = settings.maxBytes;
    const share = limit
      ? `  (${((bytes / limit) * 100).toFixed(1)}% of the ${megabytes(limit).replace(".00", "")} limit)`
      : "";
    console.log(`\n  ${shown(file)}  ${megabytes(bytes)}${share}\n`);
    const carried = assetsDir ? listFolder(assetsDir) : [];
    if (carried.length > 0) {
      const raw = carried.reduce((sum, name) => sum + fs.statSync(path.join(assetsDir, name)).size, 0);
      console.log(
        `  All ${carried.length} files of ${shown(assetsDir)} are embedded (${megabytes(raw)} before compression).\n` +
          `  To carry only what the game uses, import assets by name instead.\n`,
      );
    }
    if (limit && bytes > limit) {
      throw new Error(`${shown(file)} is over the size limit of ${megabytes(limit)}`);
    }
  }

  async function dev() {
    const outdir = at(".dev");
    fs.rmSync(outdir, { recursive: true, force: true });
    copyStatic(outdir, true);

    const ctx = await esbuild().context(options({ serve: true }));
    await ctx.watch();
    // esbuild prints the addresses it is serving on. It listens on every network
    // interface, so a phone on the same network can open the "Network" one.
    const port = await serveOnFreePort(ctx, outdir, firstPort);

    // esbuild watches the code; watch the static files too. A rebuild after copying
    // them is what tells the browser to reload.
    let pending = null;
    const onStaticChange = () => {
      clearTimeout(pending);
      pending = setTimeout(() => {
        try {
          copyStatic(outdir, true);
          ctx.rebuild().catch(() => {});
        } catch (err) {
          console.error(err);
        }
      }, 100);
    };
    fs.watch(htmlSource, onStaticChange);
    if (assetsDir && fs.existsSync(assetsDir)) {
      fs.watch(assetsDir, { recursive: true }, onStaticChange);
    }

    if (trim.renderer !== "webgl") {
      // WebGPU needs a secure context, which a plain http:// network address is not,
      // so a phone opening that address gets WebGL
      console.log(
        `\n  Phones on the "Network" address run WebGL (WebGPU needs https or localhost).\n` +
          `  For WebGPU on Android: adb reverse tcp:${port} tcp:${port}, then open ` +
          `http://localhost:${port} on the phone.\n`,
      );
    }
  }

  /**
   * Prints what the minified script is made of, to keep a build inside its size budget.
   * @param only A package to break down by folder; everything by package if not given
   * @param depth How many folder levels to show inside that package
   */
  async function analyze(singleFile, only, depth) {
    const result = await esbuild().build({
      ...options({ singleFile }),
      write: false,
      metafile: true,
      logLevel: "error",
    });
    const output = Object.values(result.metafile.outputs)[0];
    const frameworkSrc = fromSource ? framework.src.split(path.sep).join("/") : null;
    const groups = {};
    for (const [file, info] of Object.entries(output.inputs)) {
      const normalised = file.split("\\").join("/");
      const full = path.resolve(root, file).split(path.sep).join("/");
      let key = "(game)";
      if (only) {
        // Folders inside the one package, below its dist/ or lib/ folder
        const inside = normalised.split(`node_modules/${only}/`)[1];
        if (inside === undefined) continue;
        const parts = inside.replace(/^(dist|lib)\//, "").split("/");
        key = parts.slice(0, Math.min(depth, parts.length - 1)).join("/") || "(top level)";
      } else {
        const match = normalised.match(/node_modules\/((?:@[^/]+\/)?[^/]+)/);
        if (match) key = match[1];
        else if (normalised.startsWith("whiskerweb-embed-file:")) key = "(embedded assets)";
        else if (normalised.startsWith("whiskerweb-trim:")) key = "(stand-ins for what was trimmed)";
        else if (normalised.startsWith("whiskerweb-")) key = "(whiskerweb)";
        else if (TYPES[path.extname(normalised).toLowerCase()]) key = "(embedded assets)";
        else if (frameworkSrc && full.startsWith(frameworkSrc + "/")) key = "(whiskerweb)";
      }
      groups[key] = (groups[key] || 0) + info.bytesInOutput;
    }
    const total = only
      ? Object.values(groups).reduce((sum, bytes) => sum + bytes, 0)
      : output.bytes;
    console.log(`${only || "total minified"}: ${(total / 1024).toFixed(0)} KB`);
    const rows = Object.entries(groups).sort((a, b) => b[1] - a[1]);
    for (const [key, bytes] of rows.slice(0, 40)) {
      console.log(`${(bytes / 1024).toFixed(0).padStart(7)} KB  ${key}`);
    }
  }

  function manifest() {
    const wanted = settings.manifest;
    if (!wanted || !wanted.out || !wanted.folders) {
      throw new Error(
        "No asset manifest is set up: give createProject `manifest: { out, folders }` (see whiskerweb's build/manifest.js)",
      );
    }
    // Its own folder, for a game whose `assets` is null because it imports everything
    const from = wanted.assets ? at(wanted.assets) : assetsDir;
    if (!from) throw new Error("An asset manifest needs `manifest.assets`, the folder to list, when `assets` is null");
    const out = at(wanted.out);
    const made = writeAssetManifest({ assets: from, out, folders: wanted.folders });
    console.log(`${shown(out)}: ${made.count} assets`);
    if (made.skipped.length > 0) {
      console.log(`  Left out (not a kind of file that can be imported): ${made.skipped.join(", ")}`);
    }
  }

  /**
   * Does what the command line asks for (see the top of this file). Ends the process
   * with a failure code if it cannot.
   * @param {string[]} [argv]
   */
  async function run(argv = process.argv.slice(2)) {
    try {
      const flags = argv.filter((arg) => arg.startsWith("--"));
      const rest = argv.filter((arg) => !arg.startsWith("--"));
      for (const flag of flags) {
        if (!FLAGS.includes(flag)) {
          throw new Error(`Unknown option ${flag} (known: ${FLAGS.join(" ")})`);
        }
      }
      if (flags.includes("--manifest")) {
        manifest();
        return;
      }
      if (framework.assertDependenciesInstalled) framework.assertDependenciesInstalled();
      const serve = flags.includes("--serve");
      // The dev server always keeps the script apart from the page, for source maps
      const singleFile = !serve && (Boolean(settings.singleFile) || flags.includes("--single-file"));
      if (flags.includes("--analyze")) {
        await analyze(singleFile, rest[0], Number(rest[1]) || 2);
      } else if (serve) {
        await dev();
      } else {
        await build(singleFile);
      }
    } catch (err) {
      if (err && Array.isArray(err.errors)) {
        // esbuild has printed the errors it found itself, but not the ones a plugin
        // reports once the build has ended (the trim checks)
        const late = err.errors.filter((error) => error.pluginName === "whiskerweb-trim");
        if (late.length > 0) {
          console.error(
            esbuild().formatMessagesSync(late, { kind: "error", color: false }).join(""),
          );
        }
      } else {
        console.error(`\n  ${(err && err.message) || err}\n`);
      }
      process.exit(1);
    }
  }

  return { options, run };
}

module.exports = { createProject };
