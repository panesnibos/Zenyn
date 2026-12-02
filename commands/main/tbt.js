// commands/main/tbt.js — diagnostik: apakah tombol interactive dirender di chat ini.
// Sengaja BYPASS dmSafe (yang membuang tombol di DM) supaya yang diuji tombol aslinya.
const logger = require("../../lib/logger");
const { getPrefix } = require("../../lib/prefix");
const { isGroup } = require("../../lib/interactivepayload");
const { select, quick } = require("../../lib/featureutil");

const nativeButtons = () => [
  select("Pilih", [
    { title: "Tes Tombol 1", id: "tbt ok 1", description: "Balasan tombol pertama" },
    { title: "Tes Tombol 2", id: "tbt ok 2", description: "Balasan tombol kedua" }
  ]),
  quick("Tes Quick", "tbt quick")
];

// Kirim interactiveMessage mentah via relayMessage: tidak lewat dmSafe sama sekali.
const rawSend = async (client, chat, { text, footer }) => {
  const { generateWAMessageFromContent } = require("@whiskeysockets/baileys");
  const content = {
    interactiveMessage: {
      body: { text },
      nativeFlowMessage: { buttons: nativeButtons() },
      contextInfo: {}
    }
  };
  if (footer) content.interactiveMessage.footer = { text: footer };
  const full = generateWAMessageFromContent(chat, content, { userJid: client.user?.id });
  await client.relayMessage(chat, full.message, { messageId: full.key.id });
  return full.key.id;
};

const execute = async (client, message, args) => {
  const chat = message.key.remoteJid;
  const p = getPrefix(message);
  const group = isGroup(chat);
  const action = String(args[0] || "").toLowerCase();

  // Balasan tombol: id "tbt ok 1" -> command tbt, args ["ok","1"]
  if (action === "ok" || action === "quick") {
    return client.sendMessage(chat, {
      text: `✅ *TOMBOL DIKIRIM BALIK*\n\nYang masuk: ${[action, ...args.slice(1)].join(" ")}\nChat: ${group ? "GRUP" : "PRIVATE"}\n\nBerarti chat ini mendukung interactive response.`
    }, { quoted: message });
  }

  let raw = "tidak dicoba";
  try {
    const id = await rawSend(client, chat, {
      text: "🧪 *TES TOMBOL (raw)*\n\nPesan ini dikirim tanpa dmSafe. Kalau tombol muncul di bawah, chat ini merender interactive.",
      footer: `Fallback ketik: ${p}tbt ok 1`
    });
    raw = `terkirim raw (id ${id})`;
  } catch (err) {
    raw = `GAGAL: ${err.message}`;
    logger.warn(`tbt: raw ${err.message}`);
  }

  let patched = "tidak dicoba";
  if (action === "both") {
    try {
      await client.sendInteractiveMessage(chat, { text: "🧪 Tes jalur normal (dmSafe)", interactiveButtons: nativeButtons() });
      patched = "dipanggil";
    } catch (err) {
      patched = `GAGAL: ${err.message}`;
    }
  }

  const lines = [
    "🧪 *TES TOMBOL*",
    "",
    `Chat    : ${group ? "GRUP" : "PRIVATE"}`,
    `JID     : ${chat}`,
    `Raw     : ${raw}`
  ];
  if (action === "both") lines.push(`Normal  : ${patched}`);
  lines.push(
    "",
    "Cara baca:",
    "• Kalau tombol muncul di pesan di atas → chat ini render interactive.",
    "• Kalau pesan di atas terkirim tapi tanpa tombol → WA membuangnya (kasus DM).",
    `• Tekan tombolnya, atau ketik ${p}tbt ok 1 untuk cek balasan.`
  );

  await client.sendMessage(chat, { text: lines.join("\n") }, { quoted: message });
  return true;
};

module.exports = {
  name: "tbt",
  command: ["tbt"],
  category: "main",
  description: "Tes apakah tombol interactive tampil di chat ini (raw, bypass dmSafe)",
  visible: true,
  execute
};
