// An esbuild plugin that embeds asset files in the script, for builds that must be a
// single file (playable ads), in as few bytes as it safely can.
//
//   const { embedAssets } = require(path.join(frameworkRoot, "build", "embed.js"));
//   esbuild.build({ ..., plugins: [embedAssets()] });
//
//   import sand from "../assets/tex/sand.png";      // an IEmbeddedAsset (see whiskerweb)
//   ENGINE.loadAssets([{ key: "sand", path: sand, type: LoaderType.PIXI }]);
//   sand.bytes   // Uint8Array, for audio, fonts, anything read directly
//   sand.url     // a blob: URL, for anything that wants an address
//
// Three things make a file smaller than esbuild's own "dataurl" / "binary" loaders do:
//
// 1. Base 91 instead of base64. Base64 makes a file a third larger (4 characters for
//    every 3 bytes); base 91 makes it 23% larger. It is as dense as text gets while
//    staying plain: only printable ASCII (no quote, backslash, "<" or space), so the
//    file survives whatever an ad network does to HTML, whether that is wrapping it in
//    JSON or XML, re-encoding or minifying it. Denser encodings exist (about 14%
//    overhead) but rely on control characters or on the page's character set.
//
// 2. Deflate, for any file it shrinks (models, fonts; images and audio are compressed
//    already and are left alone). It is undone in the page by a small inflate written
//    out below, because `DecompressionStream` is missing from older iOS web views.
//
// 3. Models (.glb) are packed first, which is what makes deflate work on them. Vertex
//    data is floating point, which barely compresses. Here positions, normals and
//    texture coordinates are rounded to a grid, and written as the difference from the
//    vertex before, one byte plane at a time; triangle indices likewise. A model comes
//    out at roughly a fifth of its size. The page rebuilds an ordinary GLB, with the
//    same layout, vertex order and attribute types as the original, so nothing that
//    reads the model needs to know.
//
//    The rounding is the one lossy step. Its precision is relative to each mesh:
//    `position: 14` keeps 14 bits across the mesh's own size (a vertex moves by at most
//    1/8000 of it), `normal: 9` and `uv: 12` keep that many bits per unit. Only POSITION,
//    NORMAL, TANGENT and TEXCOORD attributes of meshes are rounded; skin weights, morph
//    targets, animations and everything else are kept exactly.
//
// Every file is decoded again at build time, by the very code that will run in the
// page, and compared with what went in. A mismatch fails the build.
//
// Options:
//   extensions  file extensions to embed (with the dot). Defaults to the keys of TYPES
//               below. Do not also give these extensions a `loader` in the build.
//   compress    false to skip deflate (and with it model packing). Default true.
//   models      { position, normal, uv } bits of precision, as above, or false to keep
//               models exact (they are then only deflated, to about half their size).
//               Default { position: 14, normal: 9, uv: 12 }.
//   folder      { dir } to also embed every file of a folder (any kind of file), for a
//               game that loads its assets by path, `path: "models/fox.glb"`, as a
//               build that copies the assets folder beside the script lets it. The
//               build must then import "whiskerweb-embedded-folder" before the game's
//               entry point (build/project.js does); that hands the files to the
//               engine, which from then on finds a path among them instead of fetching
//               it. `dir: null` embeds nothing and still tells the engine it is in a
//               single-file build, so that a path fails with an explanation. Unlike an
//               import, a folder is carried whole, whether or not the game uses it all.

const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

/** The media type each kind of file is given, which is what a loader picks a parser by */
const TYPES = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".hdr": "image/vnd.radiance",
  ".glb": "model/gltf-binary",
  ".bin": "application/octet-stream",
  ".mp3": "audio/mpeg",
  ".ogg": "audio/ogg",
  ".wav": "audio/wav",
  ".m4a": "audio/mp4",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};

/**
 * Media types for files that are only ever embedded as part of a whole folder (see the
 * `folder` option), never by importing them: importing a .json file, for one, has to
 * keep meaning what it always has. Anything else is "application/octet-stream".
 */
const FOLDER_TYPES = {
  ".json": "application/json",
  ".gltf": "model/gltf+json",
  ".wasm": "application/wasm",
  ".txt": "text/plain",
  ".md": "text/plain",
  ".xml": "application/xml",
  ".svg": "image/svg+xml",
};

/** The module that registers a whole folder's files with the engine */
const FOLDER_MODULE = "whiskerweb-embedded-folder";
/** Marks an import of a file that has to be embedded whatever its extension */
const FOLDER_FILE = "?whiskerweb-embedded";

const DEFAULT_MODEL_BITS = { position: 14, normal: 9, uv: 12 };

/** Deflate has to save at least this share of a file to be worth undoing in the page */
const WORTHWHILE = 0.03;

// How a file is stored
const STORED = 0;
const DEFLATED = 1;
const PACKED = 2;

// ---------------------------------------------------------------------------------
// Base 91

// Printable ASCII without the four characters that are awkward somewhere: the double
// quote and backslash (inside a string), "<" (inside a script tag) and the space
const ALPHABET =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!#$%&'()*+,-./:;=>?@[]^_`{|}~";
if (ALPHABET.length !== 91 || new Set(ALPHABET).size !== 91) {
  throw new Error("embed.js: the alphabet must be 91 different characters");
}

/**
 * basE91 (Joachim Henke's scheme): bytes are taken 13 bits at a time, or 14 when the
 * value allows, and each group is written as two characters.
 * @param {Uint8Array} bytes
 * @returns {string}
 */
function encode(bytes) {
  const codes = Buffer.allocUnsafe(Math.ceil((bytes.length * 16) / 13) + 2);
  let length = 0;
  let bits = 0;
  let count = 0;
  for (let i = 0; i < bytes.length; i++) {
    bits |= bytes[i] << count;
    count += 8;
    if (count > 13) {
      let value = bits & 8191;
      if (value > 88) {
        bits >>= 13;
        count -= 13;
      } else {
        value = bits & 16383;
        bits >>= 14;
        count -= 14;
      }
      codes[length++] = ALPHABET.charCodeAt(value % 91);
      codes[length++] = ALPHABET.charCodeAt((value / 91) | 0);
    }
  }
  if (count > 0) {
    codes[length++] = ALPHABET.charCodeAt(bits % 91);
    if (count > 7 || bits > 90) codes[length++] = ALPHABET.charCodeAt((bits / 91) | 0);
  }
  return codes.toString("latin1", 0, length);
}

// ---------------------------------------------------------------------------------
// What runs in the page. Kept as text, so that the build can run the identical code to
// check each file (see `restore` below) before it is trusted in a browser.

const RUNTIME_CORE = `
const ALPHABET = ${JSON.stringify(ALPHABET)};
const TABLE = new Uint8Array(128);
for (let i = 0; i < 91; i++) TABLE[ALPHABET.charCodeAt(i)] = i;

/** Base 91 text back to bytes */
function decode(text, length) {
  const out = new Uint8Array(length);
  let o = 0, bits = 0, count = 0, value = -1;
  for (let i = 0; i < text.length; i++) {
    const digit = TABLE[text.charCodeAt(i)];
    if (value < 0) { value = digit; continue; }
    value += digit * 91;
    bits |= value << count;
    count += (value & 8191) > 88 ? 13 : 14;
    do { out[o++] = bits; bits >>>= 8; count -= 8; } while (count > 7);
    value = -1;
  }
  if (value >= 0) out[o] = bits | (value << count);
  return out;
}

const LENGTH_BASE = [3,4,5,6,7,8,9,10,11,13,15,17,19,23,27,31,35,43,51,59,67,83,99,115,131,163,195,227,258];
const LENGTH_EXTRA = [0,0,0,0,0,0,0,0,1,1,1,1,2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,0];
const DISTANCE_BASE = [1,2,3,4,5,7,9,13,17,25,33,49,65,97,129,193,257,385,513,769,1025,1537,2049,3073,4097,6145,8193,12289,16385,24577];
const DISTANCE_EXTRA = [0,0,0,0,1,1,2,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11,12,12,13,13];
const CODE_ORDER = [16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15];

/**
 * A Huffman code as a lookup table: the next \`bits\` bits of input index an entry
 * holding the symbol (above the low 4 bits) and the length of its code (in them)
 */
function huffman(lengths, start, count) {
  const perLength = new Uint16Array(16);
  const next = new Uint16Array(16);
  let bits = 0;
  for (let i = 0; i < count; i++) {
    const length = lengths[start + i];
    perLength[length]++;
    if (length > bits) bits = length;
  }
  perLength[0] = 0;
  let code = 0;
  for (let length = 1; length < 16; length++) {
    code = (code + perLength[length - 1]) << 1;
    next[length] = code;
  }
  const size = 1 << bits;
  const table = new Uint16Array(size);
  for (let i = 0; i < count; i++) {
    const length = lengths[start + i];
    if (!length) continue;
    // Codes are read from the stream most significant bit first: reverse them
    let c = next[length]++;
    let reversed = 0;
    for (let k = 0; k < length; k++) { reversed = (reversed << 1) | (c & 1); c >>= 1; }
    for (let j = reversed; j < size; j += 1 << length) table[j] = (i << 4) | length;
  }
  return { table, mask: size - 1 };
}

let fixedCodes = null;

/** Raw deflate (RFC 1951) into a buffer of the known length */
function inflate(source, length) {
  const out = new Uint8Array(length);
  let at = 0, o = 0, hold = 0, held = 0, last = 0;

  const take = (n) => {
    while (held < n) { hold |= source[at++] << held; held += 8; }
    const value = hold & ((1 << n) - 1);
    hold >>>= n;
    held -= n;
    return value;
  };
  const symbol = (codes) => {
    while (held < 15) { hold |= source[at++] << held; held += 8; }
    const entry = codes.table[hold & codes.mask];
    const used = entry & 15;
    if (!used) throw new Error("Embedded asset is damaged");
    hold >>>= used;
    held -= used;
    return entry >>> 4;
  };

  do {
    last = take(1);
    const type = take(2);
    if (type === 0) {
      // Stored: back to a byte boundary, giving back whole bytes read ahead
      at -= held >> 3;
      hold = 0;
      held = 0;
      const size = source[at] | (source[at + 1] << 8);
      at += 4;
      out.set(source.subarray(at, at + size), o);
      o += size;
      at += size;
      continue;
    }
    let literals, distances;
    if (type === 1) {
      if (!fixedCodes) {
        const lengths = new Uint8Array(320);
        lengths.fill(8, 0, 144);
        lengths.fill(9, 144, 256);
        lengths.fill(7, 256, 280);
        lengths.fill(8, 280, 288);
        lengths.fill(5, 288, 320);
        fixedCodes = [huffman(lengths, 0, 288), huffman(lengths, 288, 32)];
      }
      literals = fixedCodes[0];
      distances = fixedCodes[1];
    } else if (type === 2) {
      const literalCount = take(5) + 257;
      const distanceCount = take(5) + 1;
      const codeCount = take(4) + 4;
      const codeLengths = new Uint8Array(19);
      for (let i = 0; i < codeCount; i++) codeLengths[CODE_ORDER[i]] = take(3);
      const codeCodes = huffman(codeLengths, 0, 19);
      const lengths = new Uint8Array(literalCount + distanceCount);
      for (let i = 0; i < lengths.length; ) {
        const s = symbol(codeCodes);
        if (s < 16) { lengths[i++] = s; continue; }
        let repeat, value = 0;
        if (s === 16) { value = lengths[i - 1]; repeat = 3 + take(2); }
        else if (s === 17) repeat = 3 + take(3);
        else repeat = 11 + take(7);
        while (repeat--) lengths[i++] = value;
      }
      literals = huffman(lengths, 0, literalCount);
      distances = huffman(lengths, literalCount, distanceCount);
    } else {
      throw new Error("Embedded asset is damaged");
    }
    for (;;) {
      let s = symbol(literals);
      if (s < 256) { out[o++] = s; continue; }
      if (s === 256) break;
      s -= 257;
      let run = LENGTH_BASE[s] + take(LENGTH_EXTRA[s]);
      const d = symbol(distances);
      let from = o - (DISTANCE_BASE[d] + take(DISTANCE_EXTRA[d]));
      while (run--) out[o++] = out[from++];
    }
  } while (!last);
  return out;
}

/**
 * Rebuilds a packed model. The packed form is a table of regions (where vertex data
 * and indices sit in the file), then each region's values as differences from the
 * value before, one byte plane at a time, then the file itself with the regions blank.
 */
function unpack(packed, size) {
  const table = new DataView(packed.buffer, packed.byteOffset, packed.byteLength);
  const regions = table.getUint32(0, true);
  let data = 4 + regions * 18;
  let planes = 0;
  for (let r = 0; r < regions; r++) {
    planes += 4 * table.getUint32(8 + r * 18, true) * packed[12 + r * 18];
  }
  const out = packed.slice(data + planes, data + planes + size);
  const view = new DataView(out.buffer);
  for (let r = 0; r < regions; r++) {
    const head = 4 + r * 18;
    const offset = table.getUint32(head, true);
    const count = table.getUint32(head + 4, true);
    const parts = packed[head + 8];
    const kind = packed[head + 9];
    const step = table.getFloat64(head + 10, true);
    const n = count * parts;
    const width = kind === 1 ? 2 : 4;
    for (let part = 0; part < parts; part++) {
      let value = 0;
      for (let i = 0; i < count; i++) {
        const slot = data + part * count + i;
        const zigzag = packed[slot] | (packed[slot + n] << 8) | (packed[slot + 2 * n] << 16) | (packed[slot + 3 * n] << 24);
        value = (value + ((zigzag >>> 1) ^ -(zigzag & 1))) | 0;
        const o = offset + (i * parts + part) * width;
        if (kind === 0) view.setFloat32(o, value * step, true);
        else if (kind === 1) view.setUint16(o, value, true);
        else view.setUint32(o, value >>> 0, true);
      }
    }
    data += 4 * n;
  }
  return out;
}

/**
 * A file's bytes from its embedded text.
 * @param text base 91
 * @param stored bytes the text decodes to
 * @param size bytes of the file
 * @param mode 0 as it is, 1 deflated, 2 a packed model, deflated
 * @param packed for mode 2, bytes of the packed form
 */
function restore(text, stored, size, mode, packed) {
  const bytes = decode(text, stored);
  if (mode === 0) return bytes;
  if (mode === 1) return inflate(bytes, size);
  return unpack(inflate(bytes, packed), size);
}
`;

/** `restore` as the build runs it, to check each file: the same source as the page's */
const restore = new Function(`${RUNTIME_CORE}\nreturn restore;`)();

const RUNTIME_MODULE = "whiskerweb-embedded-runtime";

/**
 * What an embedded file's module evaluates to. Nothing is decoded until `bytes` or
 * `url` is first read, so an asset the game never touches costs only its text.
 */
const RUNTIME = `${RUNTIME_CORE}
class EmbeddedAsset {
  constructor(text, stored, type, size, mode, packed) {
    this._source = [text, stored, size, mode, packed];
    this._bytes = null;
    this._url = null;
    this.size = size;
    this.type = type;
  }
  get bytes() {
    if (!this._bytes) {
      const s = this._source;
      this._bytes = restore(s[0], s[1], s[2], s[3], s[4]);
      this._source = null;
    }
    return this._bytes;
  }
  get url() {
    if (!this._url) this._url = URL.createObjectURL(new Blob([this.bytes], { type: this.type }));
    return this._url;
  }
}

export function embedded(text, stored, type, size, mode, packed) {
  return new EmbeddedAsset(text, stored, type, size, mode, packed);
}
`;

// ---------------------------------------------------------------------------------
// Models

const COMPONENTS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const FLOAT = 5126;
const UNSIGNED_SHORT = 5123;
const UNSIGNED_INT = 5125;

/** Which precision an attribute is rounded with; undefined for ones kept exact */
function precisionOf(attribute) {
  if (attribute === "POSITION") return "position";
  if (attribute === "NORMAL" || attribute === "TANGENT") return "normal";
  if (/^TEXCOORD_\d+$/.test(attribute)) return "uv";
  return undefined;
}

/**
 * Rounds a GLB's vertex data to a grid and lists where it and the indices sit.
 * @param {Buffer} file
 * @param {{position: number, normal: number, uv: number}} bits
 * @returns {{ bytes: Buffer, regions: object[] } | null} null for a file this does not
 * handle (not a GLB with one embedded buffer), which is then embedded as it is
 */
function roundModel(file, bits) {
  if (file.length < 28 || file.readUInt32LE(0) !== 0x46546c67 || file.readUInt32LE(4) !== 2) {
    return null;
  }
  const jsonLength = file.readUInt32LE(12);
  if (file.readUInt32LE(16) !== 0x4e4f534a) return null;
  const binHead = 20 + jsonLength;
  if (binHead + 8 > file.length || file.readUInt32LE(binHead + 4) !== 0x004e4942) return null;
  const json = JSON.parse(file.toString("utf8", 20, binHead));
  if (!json.buffers || json.buffers.length !== 1 || json.buffers[0].uri) return null;
  const bin = Buffer.from(file.subarray(binHead + 8));

  // Each accessor that holds mesh vertex data or indices, once
  const wanted = new Map();
  (json.meshes || []).forEach((mesh, meshIndex) => {
    for (const primitive of mesh.primitives || []) {
      // Compressed by an extension: its accessors do not point at plain data
      if (primitive.extensions && primitive.extensions.KHR_draco_mesh_compression) continue;
      for (const [attribute, index] of Object.entries(primitive.attributes || {})) {
        const precision = precisionOf(attribute);
        if (precision && !wanted.has(index)) wanted.set(index, { precision, mesh: meshIndex });
      }
      if (primitive.indices !== undefined && !wanted.has(primitive.indices)) {
        wanted.set(primitive.indices, { precision: "index", mesh: meshIndex });
      }
    }
  });

  const candidates = [];
  for (const [index, use] of wanted) {
    const accessor = json.accessors[index];
    if (!accessor || accessor.bufferView === undefined || accessor.sparse) continue;
    const view = json.bufferViews[accessor.bufferView];
    if (!view || view.buffer !== 0 || view.extensions) continue;
    const parts = COMPONENTS[accessor.type];
    const isIndex = use.precision === "index";
    if (isIndex) {
      if (accessor.componentType !== UNSIGNED_SHORT && accessor.componentType !== UNSIGNED_INT) {
        continue;
      }
      if (parts !== 1) continue;
    } else if (accessor.componentType !== FLOAT || !parts) continue;
    const width = accessor.componentType === UNSIGNED_SHORT ? 2 : 4;
    // Interleaved with other attributes: left alone
    if (view.byteStride && view.byteStride !== parts * width) continue;
    const offset = (view.byteOffset || 0) + (accessor.byteOffset || 0);
    const length = accessor.count * parts * width;
    if (accessor.count === 0 || offset + length > bin.length) continue;
    candidates.push({ accessor, use, offset, length, count: accessor.count, parts, width, isIndex });
  }
  // Two accessors over the same bytes: keep the first
  candidates.sort((a, b) => a.offset - b.offset);
  const chosen = [];
  let end = 0;
  for (const candidate of candidates) {
    if (candidate.offset < end) continue;
    chosen.push(candidate);
    end = candidate.offset + candidate.length;
  }

  // Positions share a grid across a mesh, sized by the mesh, so that its primitives
  // still meet and a small mesh that is drawn large keeps its shape
  const meshExtent = new Map();
  for (const c of chosen) {
    if (c.use.precision !== "position") continue;
    let extent = meshExtent.get(c.use.mesh) || 0;
    for (let i = 0; i < c.count * c.parts; i++) {
      const value = Math.abs(bin.readFloatLE(c.offset + i * 4));
      if (value > extent) extent = value;
    }
    meshExtent.set(c.use.mesh, extent);
  }

  const regions = [];
  for (const c of chosen) {
    if (c.isIndex) {
      regions.push({ offset: c.offset, count: c.count, parts: 1, kind: c.width === 2 ? 1 : 2, step: 1 });
      continue;
    }
    let step;
    if (c.use.precision === "position") {
      const extent = meshExtent.get(c.use.mesh);
      if (!(extent > 0) || !Number.isFinite(extent)) continue;
      // A power of two, so every grid point is an exact float
      step = Math.pow(2, Math.ceil(Math.log2(extent)) + 1 - bits.position);
    } else {
      step = Math.pow(2, -bits[c.use.precision]);
    }
    // Round, unless a value is not a number or too large for the grid
    const n = c.count * c.parts;
    const rounded = new Float32Array(n);
    let fits = true;
    for (let i = 0; i < n && fits; i++) {
      const value = bin.readFloatLE(c.offset + i * 4);
      const steps = Math.round(value / step) || 0; // "|| 0" turns -0 into 0
      if (!Number.isFinite(value) || Math.abs(steps) > 0x3fffffff) fits = false;
      rounded[i] = steps * step;
    }
    if (!fits) continue;
    for (let i = 0; i < n; i++) bin.writeFloatLE(rounded[i], c.offset + i * 4);
    // Bounds written in the file have to keep bounding what is in it
    if (Array.isArray(c.accessor.min) && Array.isArray(c.accessor.max)) {
      for (let part = 0; part < c.parts; part++) {
        let low = Infinity;
        let high = -Infinity;
        for (let i = part; i < n; i += c.parts) {
          if (rounded[i] < low) low = rounded[i];
          if (rounded[i] > high) high = rounded[i];
        }
        c.accessor.min[part] = low;
        c.accessor.max[part] = high;
      }
    }
    regions.push({ offset: c.offset, count: c.count, parts: c.parts, kind: 0, step });
  }
  if (regions.length === 0) return null;

  // The file again, with the edited JSON (padded with spaces to four bytes, as GLB asks)
  let text = Buffer.from(JSON.stringify(json), "utf8");
  if (text.length % 4) text = Buffer.concat([text, Buffer.alloc(4 - (text.length % 4), 0x20)]);
  const head = Buffer.alloc(20);
  head.writeUInt32LE(0x46546c67, 0);
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(20 + text.length + 8 + bin.length, 8);
  head.writeUInt32LE(text.length, 12);
  head.writeUInt32LE(0x4e4f534a, 16);
  const binChunk = Buffer.alloc(8);
  binChunk.writeUInt32LE(bin.length, 0);
  binChunk.writeUInt32LE(0x004e4942, 4);
  const bytes = Buffer.concat([head, text, binChunk, bin]);
  const binStart = 20 + text.length + 8;
  for (const region of regions) region.offset += binStart;
  return { bytes, regions };
}

/**
 * The packed form of a file whose regions are given: see `unpack` in RUNTIME_CORE
 * @param {Buffer} file
 * @param {object[]} regions
 * @returns {Buffer}
 */
function pack(file, regions) {
  const table = Buffer.alloc(4 + regions.length * 18);
  table.writeUInt32LE(regions.length, 0);
  const rest = Buffer.from(file);
  const planes = [];
  regions.forEach((region, r) => {
    const head = 4 + r * 18;
    table.writeUInt32LE(region.offset, head);
    table.writeUInt32LE(region.count, head + 4);
    table[head + 8] = region.parts;
    table[head + 9] = region.kind;
    table.writeDoubleLE(region.step, head + 10);
    const n = region.count * region.parts;
    const width = region.kind === 1 ? 2 : 4;
    const out = Buffer.alloc(4 * n);
    for (let part = 0; part < region.parts; part++) {
      let before = 0;
      for (let i = 0; i < region.count; i++) {
        const o = region.offset + (i * region.parts + part) * width;
        let value;
        if (region.kind === 0) value = Math.round(file.readFloatLE(o) / region.step);
        else if (region.kind === 1) value = file.readUInt16LE(o);
        else value = file.readUInt32LE(o) | 0;
        const difference = (value - before) | 0;
        before = value | 0;
        const zigzag = (difference << 1) ^ (difference >> 31);
        const slot = part * region.count + i;
        out[slot] = zigzag & 255;
        out[slot + n] = (zigzag >> 8) & 255;
        out[slot + 2 * n] = (zigzag >> 16) & 255;
        out[slot + 3 * n] = zigzag >>> 24;
      }
    }
    rest.fill(0, region.offset, region.offset + n * width);
    planes.push(out);
  });
  return Buffer.concat([table, ...planes, rest]);
}

// ---------------------------------------------------------------------------------

/**
 * Chooses how a file is stored and writes its module.
 * @returns {{ contents: string, report: object }}
 */
function embedFile(file, extension, options) {
  let bytes = file;
  let payload = file;
  let mode = STORED;
  let packedLength = 0;

  if (options.compress) {
    if (extension === ".glb" && options.models) {
      const model = roundModel(file, options.models);
      if (model) {
        const packed = pack(model.bytes, model.regions);
        bytes = model.bytes;
        payload = zlib.deflateRawSync(packed, { level: 9 });
        mode = PACKED;
        packedLength = packed.length;
      }
    }
    if (mode === STORED) {
      const deflated = zlib.deflateRawSync(file, { level: 9 });
      if (deflated.length < file.length * (1 - WORTHWHILE)) {
        payload = deflated;
        mode = DEFLATED;
      }
    }
  }

  const text = encode(payload);
  // What the page will get, from the code the page will run
  const restored = restore(text, payload.length, bytes.length, mode, packedLength);
  if (Buffer.compare(Buffer.from(restored.buffer, restored.byteOffset, restored.length), bytes) !== 0) {
    throw new Error("embedAssets: a file did not survive being embedded; this is a bug in build/embed.js");
  }
  const type = TYPES[extension] || FOLDER_TYPES[extension] || "application/octet-stream";
  return {
    // Marked pure, so that an asset nothing uses is left out of the bundle
    contents:
      `import { embedded } from "${RUNTIME_MODULE}";\n` +
      `export default /* @__PURE__ */ embedded("${text}", ${payload.length}, ${JSON.stringify(type)}, ${bytes.length}, ${mode}, ${packedLength});\n`,
    report: { original: file.length, text: text.length, mode },
  };
}

/**
 * @param {{ extensions?: string[], compress?: boolean,
 *   models?: false | { position?: number, normal?: number, uv?: number },
 *   folder?: { dir: string | null } }} [options]
 * @returns An esbuild plugin
 */
function embedAssets(options = {}) {
  const extensions = (options.extensions || Object.keys(TYPES)).map((e) => e.toLowerCase());
  for (const extension of extensions) {
    if (!TYPES[extension]) {
      throw new Error(
        `embedAssets: no media type known for "${extension}" (known: ${Object.keys(TYPES).join(" ")}); add it to TYPES in build/embed.js`,
      );
    }
  }
  const settings = {
    compress: options.compress !== false,
    models: options.models === false ? null : { ...DEFAULT_MODEL_BITS, ...(options.models || {}) },
  };
  if (settings.models) {
    for (const key of Object.keys(settings.models)) {
      const value = settings.models[key];
      if (!(key in DEFAULT_MODEL_BITS) || !Number.isInteger(value) || value < 4 || value > 24) {
        throw new Error(
          `embedAssets: models.${key} must be one of position, normal, uv, with 4 to 24 bits`,
        );
      }
    }
  }
  const filter = new RegExp(
    `(${extensions.map((e) => e.replace(".", "\\.")).join("|")})$`,
    "i",
  );
  // Each file's module, reused across rebuilds while the file is unchanged
  const cache = new Map();

  return {
    name: "whiskerweb-embed",
    setup(build) {
      // The two cannot both handle a file, and esbuild would quietly prefer this plugin
      const loaders = build.initialOptions.loader || {};
      for (const extension of extensions) {
        if (loaders[extension]) {
          throw new Error(
            `embedAssets: "${extension}" also has the loader "${loaders[extension]}" in the build options; remove one of the two`,
          );
        }
      }

      build.onResolve({ filter: new RegExp(`^${RUNTIME_MODULE}$`) }, () => ({
        path: RUNTIME_MODULE,
        namespace: "whiskerweb-embed",
      }));
      build.onLoad({ filter: /.*/, namespace: "whiskerweb-embed" }, () => ({
        contents: RUNTIME,
        loader: "js",
      }));

      const load = async (args) => {
        const stat = await fs.promises.stat(args.path);
        const stamp = `${stat.mtimeMs}:${stat.size}`;
        let entry = cache.get(args.path);
        if (!entry || entry.stamp !== stamp) {
          const file = await fs.promises.readFile(args.path);
          const made = embedFile(file, path.extname(args.path).toLowerCase(), settings);
          entry = { stamp, contents: made.contents };
          cache.set(args.path, entry);
        }
        return { contents: entry.contents, loader: "js", watchFiles: [args.path] };
      };
      build.onLoad({ filter, namespace: "file" }, load);

      if (!options.folder) return;

      // A whole folder: one module that imports every file in it and hands them to
      // the engine under their paths, so that `path: "models/fox.glb"` finds the
      // embedded file. A file that can also be imported by name is imported the same
      // way here, so that the two are one module and it is carried once.
      const folder = options.folder.dir;
      build.onResolve({ filter: new RegExp(`^${FOLDER_MODULE}$`) }, () => ({
        path: FOLDER_MODULE,
        namespace: "whiskerweb-embed-folder",
      }));
      build.onLoad({ filter: /.*/, namespace: "whiskerweb-embed-folder" }, () => {
        const files = folder ? listFolder(folder) : [];
        const lines = ['import { registerEmbeddedFiles } from "whiskerweb";'];
        const entries = [];
        files.forEach((file, index) => {
          const full = path.join(folder, file);
          const marked = filter.test(file) ? full : full + FOLDER_FILE;
          lines.push(`import f${index} from ${JSON.stringify(marked)};`);
          entries.push(`${JSON.stringify(file)}: f${index}`);
        });
        lines.push(`registerEmbeddedFiles({ ${entries.join(", ")} });`);
        return {
          contents: lines.join("\n"),
          loader: "js",
          resolveDir: folder || process.cwd(),
        };
      });
      const suffix = FOLDER_FILE.replace("?", "\\?");
      build.onResolve({ filter: new RegExp(`${suffix}$`) }, (args) => ({
        path: args.path.slice(0, -FOLDER_FILE.length),
        namespace: "whiskerweb-embed-file",
      }));
      build.onLoad({ filter: /.*/, namespace: "whiskerweb-embed-file" }, load);
    },
  };
}

/**
 * Every file under a folder, as paths relative to it with forward slashes, sorted.
 * Files and folders whose name starts with a dot are skipped.
 */
function listFolder(dir, prefix = "") {
  if (!fs.existsSync(dir)) return [];
  const found = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith(".")) continue;
    if (entry.isDirectory()) {
      found.push(...listFolder(path.join(dir, entry.name), `${prefix}${entry.name}/`));
    } else {
      found.push(prefix + entry.name);
    }
  }
  return found.sort();
}

module.exports = {
  embedAssets,
  embedFile,
  listFolder,
  roundModel,
  pack,
  restore,
  encode,
  TYPES,
  FOLDER_MODULE,
};
