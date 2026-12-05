const test = require("node:test");
const assert = require("node:assert/strict");
const sharp = require("sharp");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { createRequire } = require("node:module");
const { renderBrat, renderBratFrames, MAX_TEXT } = require("../lib/brat");
const { framesToWebp, safeWithExif, hasStickerExif } = require("../lib/sticker");

const root = path.resolve(__dirname, "..");
const loadMocked = (relative, mocks = {}) => {
  const file = path.join(root, relative), nativeRequire = createRequire(file), mod = { exports: {} };
  const compiled = vm.runInThisContext(`(function(require,module,exports,__dirname,__filename){\n${fs.readFileSync(file, "utf8")}\n})`, { filename: file });
  compiled((name) => Object.hasOwn(mocks, name) ? mocks[name] : nativeRequire(name), mod, mod.exports, path.dirname(file), file);
  return mod.exports;
};

test("brat renderer: Anton image renders Unicode emoji and stays 512 square", async () => {
  const png = await renderBrat("SIAP MASUK 😭🔥👍");
  const meta = await sharp(png).metadata();
  assert.equal(meta.width, 512);
  assert.equal(meta.height, 512);
  assert.equal(meta.format, "png");
  const stats = await sharp(png).stats();
  assert.ok(Math.min(...stats.channels.map((c) => c.min)) < 100, "black text rendered on white background");
  const emojiPixels = await sharp(png).extract({ left: 0, top: 250, width: 512, height: 190 }).removeAlpha().raw().toBuffer();
  let colored = 0;
  for (let i = 0; i < emojiPixels.length; i += 3) {
    if (Math.max(emojiPixels[i], emojiPixels[i + 1], emojiPixels[i + 2]) - Math.min(emojiPixels[i], emojiPixels[i + 1], emojiPixels[i + 2]) > 50) colored++;
  }
  assert.ok(colored > 100, "adjacent Unicode emojis render in color, no missing-glyph boxes");
});

test("brat renderer: blank and over-limit text rejected", async () => {
  await assert.rejects(renderBrat("  "), /Teks kosong/);
  await assert.rejects(renderBrat("x".repeat(MAX_TEXT + 1)), /Teks maksimal/);
});

test("brat frames: types text on, then hold final readable frame", async () => {
  const frames = await renderBratFrames("😭 test 🔥", 6);
  assert.equal(frames.length, 6);
  for (const frame of frames) {
    const meta = await sharp(frame).metadata();
    assert.equal(meta.width, 512);
    assert.equal(meta.height, 512);
  }
  const firstPixels = await sharp(frames[0]).raw().toBuffer();
  const lastPixels = await sharp(frames.at(-1)).raw().toBuffer();
  assert.notDeepEqual(firstPixels, lastPixels, "frame pertama mulai mengetik, frame akhir menampilkan teks lengkap");
  assert.deepEqual(frames.at(-1), frames.at(-2), "teks lengkap ditahan agar sempat dibaca");
  assert.deepEqual(frames.at(-1), frames.at(-3), "bagian akhir loop menahan teks lengkap beberapa frame");
  await assert.rejects(renderBratFrames("x", 1), /Jumlah frame/);
});

test("bratvid frames encode to animated WebP with sticker EXIF", async () => {
  const frames = await renderBratFrames("SIAP 😭🔥👍", 6);
  const webp = await safeWithExif(await framesToWebp(frames, { size: 160, fps: 4, quality: 30 }));
  const metadata = await sharp(webp, { animated: true }).metadata();
  assert.equal(metadata.format, "webp");
  assert.ok(metadata.pages > 1, "hasil berisi banyak frame");
  assert.ok(webp.length < 100 * 1024, `ukuran stiker ${webp.length} byte`);
  assert.equal(hasStickerExif(webp), true);
});

test("bratvid command: help and successful sticker path", async () => {
  const sent = [];
  const command = loadMocked("commands/tools/bratvid.js", {
    "../../lib/sticker": { safeWithExif: async (b) => b, framesToWebp: async (frames, cfg) => { assert.equal(frames.length, cfg.frames); return Buffer.from("RIFFtestWEBP"); } },
    "../../lib/brat": { renderBratFrames: async (_text, count) => Array(count).fill(Buffer.from("png")), MAX_TEXT: 200 },
    "../../lib/logger": { info() {}, warn() {}, error() {} }
  });
  const client = { sendMessage: async (_jid, payload) => { sent.push(payload); return { key: { id: "sent" } }; } };
  const msg = { key: { remoteJid: "chat@g.us" }, message: { conversation: ".bratvid teks 😭" } };
  const result = await command.execute(client, msg, ["teks", "😭"]);
  assert.equal(result, true);
  assert.ok(sent.some((payload) => payload.sticker));
  assert.equal(command.category, "tools");
});
