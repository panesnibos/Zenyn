const { createGame } = require("../../lib/gamequiz");

module.exports = {
  name: "caklontong",
  command: ["caklontong", "cl"],
  category: "game",
  visible: true,
  description: "Kuis caklontong lewat tombol, jawab benar dapat XP + gold",
  execute: createGame({ name: "caklontong", bankKey: "caklontong" }).execute
};
