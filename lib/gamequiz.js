// lib/gamequiz.js — mesin kuis game (caklontong & tebakgambar) dengan reward XP + gold.
const { db } = require("./rpgdb");
const { getPrefix } = require("./prefix");
const {
  guarded, reply, interactive, select, quick, pick, token, identity, timedStore, cooldown, dayKey
} = require("./featureutil");
const bank = require("./gamebank");

const REWARD_XP = 15;
const REWARD_GOLD = 250;
const DAILY_CAP = 20;
const TTL = 60000;

const sessions = timedStore(2000);
const dailyCounts = new Map(); // `${uid}:${hari}` -> jumlah hadiah terpakai hari ini

// Hadiah benar: XP + gold, dengan cap harian anti-farming.
const grantReward = (uid, message) => {
  const key = `${uid}:${dayKey()}`;
  const used = dailyCounts.get(key) || 0;
  if (used >= DAILY_CAP) return { capped: true };
  dailyCounts.set(key, used + 1);
  if (dailyCounts.size > 2000) {
    const today = key.slice(key.lastIndexOf(":") + 1);
    for (const k of dailyCounts.keys()) if (!k.endsWith(`:${today}`)) dailyCounts.delete(k);
  }
  db.getUser(uid, message.pushName || "Player");
  const money = db.addMoney(uid, REWARD_GOLD);
  const exp = db.addExp(uid, REWARD_XP);
  const level = exp?.levelUp ? db.getUser(uid, message.pushName || "Player").level : null;
  return { capped: false, money, levelUp: !!exp?.levelUp, level };
};

const start = async (client, message, name, quiz, { image }) => {
  const chat = message.key.remoteJid;
  const uid = identity(message);
  const key = `${chat}:${uid}`;
  if (sessions.get(key)) {
    return reply(client, message, `Masih ada kuis aktif. Jawab lewat tombol sebelumnya atau ${getPrefix(message)}${name} stop.`);
  }
  cooldown(message, name);
  const game = sessions.set(key, { id: token(), quiz }, TTL);
  try {
    if (image) {
      await client.sendMessage(chat, {
        image: { url: quiz.image },
        caption: "🖼️ *TEBAK GAMBAR*\n\nTebak gambar di atas. Pilih jawaban lewat tombol di pesan berikutnya.\n\nWaktu: 60 detik, hanya kamu yang bisa menjawab."
      }, { quoted: message });
    }
    return await interactive(
      client,
      message,
      image
        ? "Pilih jawaban yang menurutmu benar:"
        : `🧠 *CAKLONTONG*\n\n${quiz.question}\n\nWaktu: 60 detik, hanya kamu yang bisa menjawab.`,
      [select("Pilih Jawaban", quiz.options.map((option, i) => ({
        title: `${"ABCD"[i]}. ${option}`,
        id: `${name} answer ${game.id} ${i}`,
        description: "Jawab kuis"
      })))]
    );
  } catch (err) { sessions.delete(key); throw err; }
};

const answer = async (client, message, name, args) => {
  const chat = message.key.remoteJid;
  const uid = identity(message);
  const key = `${chat}:${uid}`;
  const current = sessions.get(key);
  if (!current || current.id !== args[1]) return reply(client, message, "⌛ Kuis sudah selesai/kedaluwarsa, atau bukan milikmu.");
  if (!/^[0-3]$/.test(args[2] || "")) throw new Error("Pilihan jawaban tidak valid.");
  sessions.delete(key);
  const correct = Number(args[2]) === current.quiz.answer;
  const answerText = current.quiz.options[current.quiz.answer];
  const again = quick("Main Lagi", name);
  if (!correct) {
    return interactive(client, message, `❌ *Salah!*\n\nJawaban yang benar: *${answerText}*\nBelum dapat hadiah, coba lagi.`, [again]);
  }
  const res = grantReward(uid, message);
  if (res.capped) {
    return interactive(client, message, `✅ *Benar!* Jawabannya *${answerText}*.\n\nHadiah harianmu sudah habis (maks ${DAILY_CAP}/hari), tetap bisa main lagi.`, [again]);
  }
  const lines = [`✅ *Benar!* Jawabannya *${answerText}*.`, "", `🎁 Hadiah: +${REWARD_GOLD} gold, +${REWARD_XP} XP`];
  if (typeof res.money === "number") lines.push(`💰 Total gold: ${res.money}`);
  if (res.levelUp) lines.push(`🎉 *LEVEL UP!* Sekarang level ${res.level}`);
  return interactive(client, message, lines.join("\n"), [again]);
};

const stop = async (client, message) => {
  const chat = message.key.remoteJid;
  const uid = identity(message);
  sessions.delete(`${chat}:${uid}`);
  return reply(client, message, "Kuis milikmu dihentikan.");
};

const createGame = ({ name, bankKey, image = false }) => {
  const execute = async (client, message, args) => {
    if (args[0] === "answer") return answer(client, message, name, args);
    if (args[0] === "stop") return stop(client, message);
    return start(client, message, name, pick(bank.load()[bankKey]), { image });
  };
  return { execute: guarded(name, execute) };
};

module.exports = { createGame, _internal: { REWARD_XP, REWARD_GOLD, DAILY_CAP, TTL, sessions, dailyCounts } };
