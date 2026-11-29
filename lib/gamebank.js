const fs = require("fs");
const path = require("path");

let bank;
const load = () => {
  if (bank) return bank;
  const raw = fs.readFileSync(path.join(__dirname, "../database/game.json"), "utf8").replace(/^\uFEFF/, "");
  const parsed = JSON.parse(raw);
  for (const key of ["caklontong", "tebakgambar"]) {
    if (!Array.isArray(parsed[key]) || !parsed[key].length) throw new Error(`Bank game ${key} kosong.`);
    for (const quiz of parsed[key]) {
      const optionsOk = Array.isArray(quiz.options) && quiz.options.length === 4 && quiz.options.every((o) => typeof o === "string" && o);
      const answerOk = Number.isInteger(quiz.answer) && quiz.answer >= 0 && quiz.answer <= 3;
      const textOk = key === "tebakgambar"
        ? typeof quiz.image === "string" && /^https?:\/\//.test(quiz.image)
        : typeof quiz.question === "string" && quiz.question.trim().length > 0;
      if (!optionsOk || !answerOk || !textOk) throw new Error(`Bank game ${key} tidak valid.`);
    }
  }
  bank = parsed;
  return bank;
};

module.exports = { load };
