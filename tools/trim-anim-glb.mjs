// Keeps only the skeleton and the named animations of a .glb (no meshes, skins or textures).
// node tools/trim-anim-glb.mjs in.glb out.glb Clip_A Clip_B ...
import fs from 'fs';

const [input, output, ...keep] = process.argv.slice(2);
if (!input || !output || !keep.length) {
  console.error('usage: node tools/trim-anim-glb.mjs in.glb out.glb Clip_A [Clip_B ...]');
  process.exit(1);
}
const glb = fs.readFileSync(input);
const jsonLength = glb.readUInt32LE(12);
const json = JSON.parse(glb.subarray(20, 20 + jsonLength).toString('utf8'));
const binHeader = 20 + jsonLength;
const bin = glb.subarray(binHeader + 8, binHeader + 8 + glb.readUInt32LE(binHeader));

const animations = (json.animations ?? []).filter(a => keep.includes(a.name));
const missing = keep.filter(name => !animations.some(a => a.name === name));
if (missing.length) { console.error('missing clips:', missing.join(', ')); process.exit(1); }

// copy every accessor the kept clips use into a fresh, tightly packed buffer
const accessors = [], bufferViews = [], chunks = [];
let offset = 0;
const remap = new Map();
function copyAccessor(index) {
  if (remap.has(index)) return remap.get(index);
  const a = json.accessors[index], view = json.bufferViews[a.bufferView];
  const components = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[a.type];
  const bytes = { 5126: 4, 5125: 4, 5123: 2, 5122: 2, 5121: 1, 5120: 1 }[a.componentType];
  const stride = view.byteStride ?? components * bytes;
  const start = (view.byteOffset ?? 0) + (a.byteOffset ?? 0);
  const packed = Buffer.alloc(a.count * components * bytes);
  for (let i = 0; i < a.count; i++) bin.copy(packed, i * components * bytes, start + i * stride, start + i * stride + components * bytes);
  const pad = (4 - (offset % 4)) % 4;
  if (pad) { chunks.push(Buffer.alloc(pad)); offset += pad; }
  bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: packed.length });
  chunks.push(packed); offset += packed.length;
  const copy = { ...a, bufferView: bufferViews.length - 1 };
  delete copy.byteOffset; delete copy.sparse;
  accessors.push(copy);
  remap.set(index, accessors.length - 1);
  return accessors.length - 1;
}
const kept = animations.map(a => ({
  ...a,
  samplers: a.samplers.map(s => ({ ...s, input: copyAccessor(s.input), output: copyAccessor(s.output) }))
}));

const nodes = json.nodes.map(n => { const c = { ...n }; delete c.mesh; delete c.skin; return c; });
const out = {
  asset: json.asset, scene: json.scene ?? 0, scenes: json.scenes, nodes, animations: kept,
  accessors, bufferViews, buffers: [{ byteLength: offset }]
};
let jsonBuf = Buffer.from(JSON.stringify(out));
jsonBuf = Buffer.concat([jsonBuf, Buffer.alloc((4 - (jsonBuf.length % 4)) % 4, 0x20)]);
let binBuf = Buffer.concat(chunks);
binBuf = Buffer.concat([binBuf, Buffer.alloc((4 - (binBuf.length % 4)) % 4)]);
const header = Buffer.alloc(12);
header.write('glTF', 0); header.writeUInt32LE(2, 4);
header.writeUInt32LE(12 + 8 + jsonBuf.length + 8 + binBuf.length, 8);
const chunk = (type, data) => { const h = Buffer.alloc(8); h.writeUInt32LE(data.length, 0); h.write(type, 4); return Buffer.concat([h, data]); };
fs.writeFileSync(output, Buffer.concat([header, chunk('JSON', jsonBuf), chunk('BIN\0', binBuf)]));
console.log(`${output}: ${kept.map(a => a.name).join(', ')} (${(fs.statSync(output).size / 1024).toFixed(0)} KB)`);
