const logger = require("../../lib/logger");
const { safeWithExif, framesToWebp } = require("../../lib/sticker");
const { renderBratFrames, MAX_TEXT } = require("../../lib/brat");

const MAX_STICKER_BYTES = 100 * 1024;
const LADDER = [
  { size: 256, fps: 4, quality: 50, frames: 12 },
  { size: 224, fps: 4, quality: 40, frames: 10 },
  { size: 192, fps: 4, quality: 30, frames: 8 }
];

const quotedText = (message) => {
  const body = message.message || {};
  const context = body.extendedTextMessage?.contextInfo || body.imageMessage?.contextInfo || body.videoMessage?.contextInfo || {};
  const quoted = context.quotedMessage || {};
  return quoted.conversation || quoted.extendedTextMessage?.text || quoted.imageMessage?.caption || quoted.videoMessage?.caption || null;
};

const execute = async (client, message, args) => {
  const sender = message.key.remoteJid;
  const text = args.join(" ").trim() || String(quotedText(message) || "").trim();
  if (!text) {
    await client.sendMessage(sender, { text: "❌ Format: *.bratvid <teks>*\nEmoji Unicode bisa langsung dipakai. Bisa juga reply teks lalu ketik *.bratvid*" }, { quoted: message });
    return false;
  }
  if (text.length > MAX_TEXT) {
    await client.sendMessage(sender, { text: `❌ Teks maksimal ${MAX_TEXT} karakter` }, { quoted: message });
    return false;
  }

  await client.sendMessage(sender, { text: "⏳ Membuat sticker brat animasi..." }, { quoted: message });
  try {
    let sticker = null;
    for (const cfg of LADDER) {
      const frames = await renderBratFrames(text, cfg.frames);
      const webp = await framesToWebp(frames, cfg);
      const candidate = await safeWithExif(webp);
      if (candidate.length <= MAX_STICKER_BYTES) { sticker = candidate; break; }
    }
    if (!sticker) throw new Error("Sticker animasi terlalu besar. Coba teks lebih pendek.");
    await client.sendMessage(sender, { sticker }, { quoted: message });
    logger.info(`bratvid ok: ${sender} len=${text.length}`);
    return true;
  } catch (err) {
    logger.error(`bratvid error: ${err.message}`);
    await client.sendMessage(sender, { text: `❌ Gagal membuat bratvid: ${err.message}` }, { quoted: message });
    return false;
  }
};

module.exports = {
  name: "bratvid",
  command: ["bratvid"],
  category: "tools",
  visible: true,
  limit: 1,
  description: "Buat sticker brat animasi dari teks dan emoji",
  execute,
  _internal: { execute, LADDER, MAX_STICKER_BYTES }
};
