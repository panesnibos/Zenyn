// Game: caklontong & tebakgambar — reward XP+gold, ownership, cap harian, bank valid.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { createRequire } = require("node:module");
const util = require("../lib/featureutil");
const { setPrefix } = require("../lib/prefix");

const root = path.resolve(__dirname, "..");
const loadMocked = (relative, mocks = {}) => {
  const file = path.join(root, relative);
  const nativeRequire = createRequire(file);
  const mod = { exports: {} };
  const compiled = vm.runInThisContext(`(function(require,module,exports,__dirname,__filename){\n${fs.readFileSync(file, "utf8")}\n})`, { filename: file });
  compiled((name) => Object.hasOwn(mocks, name) ? mocks[name] : nativeRequire(name), mod, mod.exports, path.dirname(file), file);
  return mod.exports;
};

let messageId = 0;
const message = (uid = "628100000001", chat = "120363000000@g.us") => ({
  key: { id: `game-${++messageId}`, remoteJid: chat, participant: `${uid}@s.whatsapp.net` },
  canonicalUserId: uid, pushName: "Pemain Uji",
  message: { conversation: "command" }
});

const mockClient = () => {
  const sent = [];
  return {
    sent,
    async sendMessage(_jid, payload, options) { sent.push({ payload, options }); return { key: { id: "sent" } }; },
    async sendInteractiveMessage(_jid, payload, options) { sent.push({ payload, options }); }
  };
};
const buttonIds = (entry) => entry.payload.interactiveButtons.flatMap((button) => {
  const data = JSON.parse(button.buttonParamsJson);
  return button.name === "single_select" ? data.sections.flatMap((s) => s.rows.map((r) => r.id)) : [data.id];
});

const fakeDb = () => {
  const users = {};
  const rewards = [];
  const db = {
    getUser: (id, name) => (users[id] ||= { id, name, level: 1, money: 500, exp: 0 }),
    addMoney: (id, amount) => { db.getUser(id); users[id].money = Math.max(0, users[id].money + amount); rewards.push(["money", id, amount]); return users[id].money; },
    addExp: (id, amount) => { db.getUser(id); users[id].exp += amount; rewards.push(["exp", id, amount]); return { levelUp: false, total: 0, rewards: [] }; }
  };
  return { db, users, rewards };
};

const defaultQuiz = { caklontong: { question: "Uji?", options: ["A", "B", "C", "D"], answer: 1 },
  tebakgambar: { image: "https://upload.wikimedia.org/x.jpg", options: ["A", "B", "C", "D"], answer: 2 } };

const createGame = (runtime, name, quiz) => {
  const file = path.join(root, "lib/gamequiz.js");
  const nativeRequire = createRequire(file);
  const mod = { exports: {} };
  const compiled = vm.runInThisContext(`(function(require,module,exports,__dirname,__filename){\n${fs.readFileSync(file, "utf8")}\n})`, { filename: file });
  const mocks = {
    "./rpgdb": { db: runtime.db },
    "./prefix": nativeRequire("./prefix"),
    "./featureutil": { ...util, cooldown() {}, pick: () => quiz },
    "./gamebank": { load: () => ({ [name]: [quiz] }) }
  };
  compiled((n) => (Object.hasOwn(mocks, n) ? mocks[n] : nativeRequire(n)), mod, mod.exports, path.dirname(file), file);
  return mod.exports.createGame({ name, bankKey: name, image: name === "tebakgambar" }).execute;
};

test("bank game: 20 soal tiap game, opsi & jawaban valid, URL gambar https", () => {
  const bank = require("../lib/gamebank").load();
  for (const key of ["caklontong", "tebakgambar"]) {
    assert.ok(bank[key].length >= 20, `${key} >= 20 soal`);
    for (const quiz of bank[key]) {
      assert.equal(quiz.options.length, 4);
      assert.ok(quiz.options[quiz.answer]);
      assert.ok(Number.isInteger(quiz.answer) && quiz.answer >= 0 && quiz.answer <= 3);
    }
    if (key === "tebakgambar") for (const quiz of bank[key]) assert.match(quiz.image, /^https:\/\/upload\.wikimedia\.org/);
  }
  assert.ok(new Set(bank.caklontong.map((q) => q.question)).size === bank.caklontong.length, "soal caklontong unik");
});

test("caklontong: benar dapat XP+gold, salah tanpa hadiah, ownership dan stop", async () => {
  const runtime = fakeDb();
  const execute = createGame(runtime, "caklontong", defaultQuiz.caklontong);
  const client = mockClient(), a = message(), b = message("628100000002");

  await execute(client, a, []);
  const ids = buttonIds(client.sent.at(-1));
  await execute(client, b, ids[1].split(" ").slice(1)); assert.match(client.sent.at(-1).payload.text, /bukan milikmu/);
  await execute(client, a, ids[0].split(" ").slice(1));
  assert.match(client.sent.at(-1).payload.text, /Salah!.*Jawaban yang benar: \*B\*/s);
  assert.equal(runtime.rewards.length, 0, "salah tidak dapat hadiah");

  await execute(client, a, []);
  const ids2 = buttonIds(client.sent.at(-1));
  await execute(client, a, ids2[1].split(" ").slice(1));
  assert.match(client.sent.at(-1).payload.text, /Benar!.*\+250 gold, \+15 XP/s);
  assert.deepEqual(runtime.rewards, [["money", "628100000001", 250], ["exp", "628100000001", 15]]);

  await execute(client, a, ids2[1].split(" ").slice(1)); assert.match(client.sent.at(-1).payload.text, /sudah selesai/);
  await execute(client, a, []); await execute(client, a, ["stop"]);
  assert.match(client.sent.at(-1).payload.text, /dihentikan/);
});

test("caklontong: cap harian 20 hadiah, ke-21 tetap benar tapi tanpa hadiah", async () => {
  const runtime = fakeDb();
  const execute = createGame(runtime, "caklontong", defaultQuiz.caklontong);
  const client = mockClient(), msg = message();
  let last;
  for (let i = 1; i <= 21; i++) {
    await execute(client, msg, []);
    const id = buttonIds(client.sent.filter((s) => s.payload.interactiveButtons).at(-1))[1];
    await execute(client, msg, id.split(" ").slice(1));
    last = client.sent.at(-1).payload.text;
    if (i === 20) assert.match(last, /\+250 gold/);
  }
  assert.match(last, /hadiah harianmu sudah habis/i);
  assert.equal(runtime.rewards.filter(([what]) => what === "money").length, 20);
});

test("tebakgambar: kirim gambar dulu lalu tombol, jawaban benar = reward", async () => {
  const runtime = fakeDb();
  const execute = createGame(runtime, "tebakgambar", defaultQuiz.tebakgambar);
  const client = mockClient(), msg = message();

  await execute(client, msg, []);
  assert.equal(client.sent.length, 2, "gambar + tombol");
  assert.equal(client.sent[0].payload.image.url, defaultQuiz.tebakgambar.image);
  assert.match(client.sent[0].payload.caption, /TEBAK GAMBAR/);

  const ids = buttonIds(client.sent[1]);
  await execute(client, msg, ids[2].split(" ").slice(1));
  assert.match(client.sent.at(-1).payload.text, /Benar!.*Jawabannya \*C\*/s);
  assert.equal(runtime.rewards.length, 2, "tebakgambar benar: gold + XP");
});

test("game commands: kategori game, alias, dan menu memuat gamemenu", () => {
  for (const name of ["caklontong", "tebakgambar"]) {
    const cmd = require(path.join(root, "commands/game", `${name}.js`));
    assert.equal(cmd.category, "game");
    assert.equal(cmd.visible, true);
    assert.ok(cmd.command.includes(name));
    assert.equal(typeof cmd.execute, "function");
  }
  assert.ok(require("../commands/game/caklontong").command.includes("cl"));
  const menu = require("../commands/main/menu")._internal;
  assert.equal(menu.CAT_ALIAS.gamemenu, "game");
  assert.ok(menu.OTHER_ROWS.some((row) => row.id === "gamemenu"));
});

test("fallback interaktif: tombol tak didukung tetap bisa dijawab lewat teks", async () => {
  const runtime = fakeDb();
  const execute = createGame(runtime, "caklontong", defaultQuiz.caklontong);
  const client = mockClient(), msg = message();
  client.sendInteractiveMessage = async () => { throw new Error("unsupported"); };
  setPrefix(msg, "#");
  await execute(client, msg, []);
  const text = client.sent.at(-1).payload.text;
  const line = text.split("\n").find((l) => l.startsWith("B. B"));
  assert.ok(line, "jawaban tampil sebagai teks fallback");
  await execute(client, msg, line.split(": ")[1].replace(/^#/, "").split(" ").slice(1));
  assert.match(client.sent.at(-1).payload.text, /Benar!/);
});
