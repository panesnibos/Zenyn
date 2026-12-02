// .tbt: tombol raw (bypass dmSafe) tetap terkirim di DM, dan balasan tombol dikenali.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { createRequire } = require("node:module");

const root = path.resolve(__dirname, "..");
const loadMocked = (relative, mocks = {}) => {
  const file = path.join(root, relative);
  const nativeRequire = createRequire(file);
  const mod = { exports: {} };
  const compiled = vm.runInThisContext(`(function(require,module,exports,__dirname,__filename){\n${fs.readFileSync(file, "utf8")}\n})`, { filename: file });
  compiled((name) => (Object.hasOwn(mocks, name) ? mocks[name] : nativeRequire(name)), mod, mod.exports, path.dirname(file), file);
  return mod.exports;
};

const baileysMock = {
  generateWAMessageFromContent: (jid, content) => ({
    key: { id: "raw-1", remoteJid: jid },
    message: content
  })
};

const load = () => loadMocked("commands/main/tbt.js", { "@whiskeysockets/baileys": baileysMock });

const mockClient = () => {
  const sent = [];
  const relays = [];
  return {
    sent, relays,
    async sendMessage(jid, payload) { sent.push({ jid, payload }); return { key: { id: "m1" } }; },
    async relayMessage(jid, msg) { relays.push({ jid, msg }); },
    async sendInteractiveMessage(jid, payload) { sent.push({ jid, payload, via: "normal" }); }
  };
};

const msg = (jid) => ({ key: { remoteJid: jid }, pushName: "Uji", message: { conversation: ".tbt" } });

test("tbt: tombol raw tetap punya interactiveMessage di private chat", async () => {
  const cmd = load();
  for (const jid of ["120363000000@g.us", "628123456789@s.whatsapp.net"]) {
    const client = mockClient();
    await cmd.execute(client, msg(jid), []);
    assert.equal(client.relays.length, 1, `${jid}: kirim raw sekali`);
    const buttons = client.relays[0].msg.interactiveMessage?.nativeFlowMessage?.buttons;
    assert.equal(buttons.length, 2, `${jid}: dua tombol ikut terkirim`);
    assert.match(client.sent.at(-1).payload.text, /terkirim raw/);
  }
  // DM tidak boleh jatuh ke fallback teks dmSafe
  const client = mockClient();
  await cmd.execute(client, msg("628123456789@s.whatsapp.net"), []);
  assert.equal(client.sent.some((s) => s.via === "normal"), false, "tbt tidak memakai jalur dmSafe");
  assert.equal(client.sent.at(-1).payload.text.includes("Ketik salah satu"), false);
});

test("tbt: balasan tombol dikenali sebagai command tbt ok / tbt quick", async () => {
  const cmd = load();
  const client = mockClient();
  await cmd.execute(client, msg("628123456789@s.whatsapp.net"), ["ok", "1"]);
  assert.match(client.sent.at(-1).payload.text, /Yang masuk: ok 1/);
  assert.match(client.sent.at(-1).payload.text, /PRIVATE/);
  await cmd.execute(client, msg("120363000000@g.us"), ["quick"]);
  assert.match(client.sent.at(-1).payload.text, /Yang masuk: quick/);
  assert.equal(client.relays.length, 0, "balasan tombol tidak mengirim ulang tombol");
});

test("tbt: metadata command", () => {
  const cmd = require("../commands/main/tbt");
  assert.deepEqual(cmd.command, ["tbt"]);
  assert.equal(cmd.category, "main");
  assert.equal(cmd.visible, true);
  assert.equal(typeof cmd.execute, "function");
});
