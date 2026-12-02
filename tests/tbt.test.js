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

const load = (helper) => loadMocked("commands/main/tbt.js", {
  baileys_helper: helper,
  "@whiskeysockets/baileys": {
    generateWAMessageFromContent: (jid, content) => ({ key: { id: "raw-1", remoteJid: jid }, message: content })
  }
});

const mockClient = () => {
  const sent = [];
  const relays = [];
  return {
    sent, relays, user: { id: "628000@s.whatsapp.net" },
    async sendMessage(jid, payload) { sent.push({ jid, payload }); return { key: { id: "m1" } }; },
    async relayMessage(jid, msg) { relays.push({ jid, msg }); }
  };
};

const msg = (jid) => ({ key: { remoteJid: jid }, pushName: "Uji", message: { conversation: ".tbt" } });

test("tbt: jalur helper dipakai (bukan raw) supaya tombol benar-benar dirender", async () => {
  const calls = [];
  const helper = { sendInteractiveMessage: async (_c, jid, payload) => { calls.push({ jid, payload }); return { key: { id: "h1" } }; } };
  const cmd = load(helper);

  for (const jid of ["120363000000@g.us", "628123456789@s.whatsapp.net"]) {
    const client = mockClient();
    await cmd.execute(client, msg(jid), []);
    assert.equal(calls.at(-1).jid, jid);
    assert.equal(calls.at(-1).payload.interactiveButtons.length, 2, `${jid}: tombol lewat helper`);
    assert.equal(client.relays.length, 0, `${jid}: raw tidak dipakai default`);
    assert.match(client.sent.at(-1).payload.text, /Helper  : berhasil/);
    assert.match(client.sent.at(-1).payload.text, /Raw     : dilewati/);
  }
});

test("tbt both: helper dan raw sama-sama dicoba, hasil dilaporkan terpisah", async () => {
  const helper = { sendInteractiveMessage: async () => ({ key: { id: "h1" } }) };
  const cmd = load(helper);
  const client = mockClient();
  await cmd.execute(client, msg("628123456789@s.whatsapp.net"), ["both"]);
  assert.equal(client.relays.length, 1, "raw ikut dikirim saat .tbt both");
  const report = client.sent.at(-1).payload.text;
  assert.match(report, /Helper  : berhasil/);
  assert.match(report, /Raw     : berhasil/);
});

test("tbt: kalau helper melempar error, dilaporkan bukan crash", async () => {
  const helper = { sendInteractiveMessage: async () => { throw new Error("boom"); } };
  const cmd = load(helper);
  const client = mockClient();
  await cmd.execute(client, msg("628123456789@s.whatsapp.net"), []);
  assert.match(client.sent.at(-1).payload.text, /Helper  : GAGAL: boom/);
});

test("tbt: balasan tombol dikenali, metadata command benar", async () => {
  const cmd = load({ sendInteractiveMessage: async () => ({ key: { id: "h1" } }) });
  const client = mockClient();
  await cmd.execute(client, msg("628123456789@s.whatsapp.net"), ["ok", "1"]);
  assert.match(client.sent.at(-1).payload.text, /Yang masuk: ok 1/);
  assert.match(client.sent.at(-1).payload.text, /PRIVATE/);
  assert.deepEqual(cmd.command, ["tbt"]);
  assert.equal(cmd.category, "main");
});
