const { createGame } = require("../../lib/gamequiz");

module.exports = {
  name: "tebakgambar",
  command: ["tebakgambar", "tg"],
  category: "game",
  visible: true,
  description: "Tebak gambar lewat tombol, jawab benar dapat XP + gold",
  execute: createGame({ name: "tebakgambar", bankKey: "tebakgambar", image: true }).execute
};
