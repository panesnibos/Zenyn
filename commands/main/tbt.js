// commands/main/tbt.js — diagnostik tombol interactive.
// Membandingkan dua jalur kirim:
//   helper : lewat baileys_helper (menambah node biz>interactive>native_flow, + node bot di DM)
//   raw    : relayMessage mentah tanpa additionalNodes (diharapkan gagal render)
const logger = require("../../lib/logger");
const helper = require("baileys_helper");
const { getPrefix } = require("../../lib/prefix");
const { isGroup } = require("../../lib/interactivepayload");
const { select, quick } = require("../../lib/featureutil");

const buttons = () => [
  select("Pilih", [
    { title: "Tes Tombol 1", id: "tbt ok 1", description: "Balasan tombol pertama" },
    { title: "Tes Tombol 2", id: "tbt ok 2", description: "Balasan tombol kedua" }
  ]),
  quick("Tes Quick", "tbt quick")
];

const viaHelper = (client, chat, payload) => helper.sendInteractiveMessage(client, chat, payload);

const viaRaw = async (client, chat, text, footer) => {
  const { generateWAMessageFromContent } = require("@whiskeysockets/baileys");
  const content = {
    interactiveMessage: {
      body: { text },
      nativeFlowMessage: { buttons: buttons() },
      contextInfo: {}
    }
  };
  if (footer) content.interactiveMessage.footer = { text: footer };
  const full = generateWAMessageFromContent(chat, content, { userJid: client.user?.id });
  await client.relayMessage(chat, full.message, { messageId: full.key.id });
  return full.key.id;
};

const attempt = async (fn) => {
  try {
    const out = await fn();
    return out ? "berhasil" : "dipanggil";
  } catch (err) {
    logger.warn(`tbt: ${err.message}`);
    return `GAGAL: ${err.message}`;
  }
};

const execute = async (client, message, args) => {
  const chat = message.key.remoteJid;
  const p = getPrefix(message);
  const group = isGroup(chat);
  const action = String(args[0] || "").toLowerCase();

  // Balasan tombol: id "tbt ok 1" -> args ["ok","1"]
  if (action === "ok" || action === "quick") {
    return client.sendMessage(chat, {
      text: `✅ *TOMBOL DIKIRIM BALIK*\n\nYang masuk: ${[action, ...args.slice(1)].join(" ")}\nChat: ${group ? "GRUP" : "PRIVATE"}`
    }, { quoted: message });
  }

  const footer = `Fallback ketik: ${p}tbt ok 1`;
  const body = "🧪 *TES TOMBOL — jalur helper*\n\nPesan ini lewat baileys_helper. Tombol harus muncul di bawah.";
  const helperResult = await attempt(() => viaHelper(client, chat, { text: body, footer, interactiveButtons: buttons() }));

  let rawResult = "dilewati";
  if (action === "raw" || action === "both") {
    rawResult = await attempt(() => viaRaw(client, chat, "🧪 *TES TOMBOL — jalur raw*\n\nTanpa additionalNodes. Bandingkan dengan pesan sebelumnya.", footer));
  }

  const lines = [
    "🧪 *HASIL TES TOMBOL*",
    "",
    `Chat    : ${group ? "GRUP" : "PRIVATE"}`,
    `JID     : ${chat}`,
    `Helper  : ${helperResult}`,
    `Raw     : ${rawResult}`,
    "",
    "Pesan pertama (helper) tombolnya harus tampil.",
    `Tekan tombolnya, atau ketik ${p}tbt ok 1.`
  ];
  await client.sendMessage(chat, { text: lines.join("\n") }, { quoted: message });
  return true;
};

module.exports = {
  name: "tbt",
  command: ["tbt"],
  category: "main",
  description: "Tes tombol interactive: jalur helper vs raw (grup & private)",
  visible: true,
  execute
};
