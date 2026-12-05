const path = require("path");
const { createCanvas, GlobalFonts } = require("@napi-rs/canvas");
const emojiRegex = require("emoji-regex");

const SIZE = 512;
const PAD = 48;
const MAX_TEXT = 200;
const MIN_FONT = 18;
const MAX_FONT = 150;
const LINE_RATIO = 1.08;
const EMOJI_REGEX = emojiRegex();
const SEGMENTER = new Intl.Segmenter("id", { granularity: "grapheme" });
let fontsReady = false;

const ensureFonts = () => {
  if (fontsReady) return;
  const dir = path.join(__dirname, "../assets/fonts");
  const anton = GlobalFonts.registerFromPath(path.join(dir, "Anton-Regular.ttf"), "BratAnton");
  const emoji = GlobalFonts.registerFromPath(path.join(dir, "NotoColorEmoji.ttf"), "BratEmoji");
  if (!anton || !emoji) throw new Error("Font brat tidak tersedia");
  fontsReady = true;
};

const normalizeText = (input) => {
  const text = String(input || "").replace(/\s+/gu, " ").trim();
  if (!text) throw new Error("Teks kosong");
  if (text.length > MAX_TEXT) throw new Error(`Teks maksimal ${MAX_TEXT} karakter`);
  return text;
};

const isEmoji = (text) => {
  EMOJI_REGEX.lastIndex = 0;
  return EMOJI_REGEX.test(text);
};
const renderUnit = (unit) => unit.emoji ? unit.text.replace(/\uFE0F/gu, "") : unit.text;
const font = (size, emoji = false) => `${emoji ? Math.round(size * 0.82) : size}px ${emoji ? "BratEmoji" : "BratAnton"}`;
const measure = (ctx, unit, size) => {
  ctx.font = font(size, unit.emoji);
  return ctx.measureText(renderUnit(unit)).width;
};

const splitWords = (text) => {
  const words = [];
  let word = [];
  for (const { segment } of SEGMENTER.segment(text)) {
    if (/^\s+$/u.test(segment)) {
      if (word.length) words.push(word);
      word = [];
    } else {
      word.push({ text: segment, emoji: isEmoji(segment) });
    }
  }
  if (word.length) words.push(word);
  return words;
};

const wrap = (ctx, text, size, maxWidth) => {
  const lines = [];
  let line = [];
  let width = 0;
  const space = { text: " ", emoji: false };
  const spaceWidth = measure(ctx, space, size);
  const push = () => {
    if (line.length) lines.push({ units: line, width });
    line = [];
    width = 0;
  };

  for (const word of splitWords(text)) {
    const wordWidth = word.reduce((sum, unit) => sum + measure(ctx, unit, size), 0);
    if (line.length && width + spaceWidth + wordWidth <= maxWidth) {
      line.push(space);
      width += spaceWidth;
    } else if (line.length) {
      push();
    }
    for (const unit of word) {
      const unitWidth = measure(ctx, unit, size);
      if (line.length && width + unitWidth > maxWidth) push();
      line.push(unit);
      width += unitWidth;
    }
  }
  push();
  return lines;
};

const fit = (ctx, text) => {
  const maxWidth = SIZE - PAD * 2;
  const maxHeight = SIZE - PAD * 2;
  for (let size = MAX_FONT; size >= MIN_FONT; size--) {
    const lines = wrap(ctx, text, size, maxWidth);
    if (lines.length * size * LINE_RATIO <= maxHeight) return { lines, size };
  }
  throw new Error("Teks terlalu panjang untuk sticker");
};

const renderBrat = async (input, { scale = 1, yOffset = 0 } = {}) => {
  const text = normalizeText(input);
  ensureFonts();
  const canvas = createCanvas(SIZE, SIZE);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, SIZE, SIZE);
  const { lines, size } = fit(ctx, text);
  const lineHeight = size * LINE_RATIO;
  const blockHeight = lines.length * lineHeight;

  ctx.save();
  ctx.translate(SIZE / 2, SIZE / 2 + yOffset);
  ctx.scale(scale, scale);
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#000";
  lines.forEach((line, index) => {
    let x = -line.width / 2;
    const y = -blockHeight / 2 + lineHeight * (index + 0.5);
    for (let i = 0; i < line.units.length;) {
      const emoji = line.units[i].emoji;
      let run = renderUnit(line.units[i++]);
      while (!emoji && i < line.units.length && !line.units[i].emoji) run += renderUnit(line.units[i++]);
      ctx.font = font(size, emoji);
      ctx.fillText(run, x, y);
      x += ctx.measureText(run).width;
    }
  });
  ctx.restore();
  return canvas.encode("png");
};

const renderBratFrames = async (input, count = 8) => {
  const text = normalizeText(input);
  if (!Number.isInteger(count) || count < 2 || count > 24) throw new Error("Jumlah frame tidak valid");
  const chars = [...text];
  const revealFrames = Math.max(2, Math.ceil(count / 3));
  const frames = [];
  for (let i = 0; i < revealFrames; i++) {
    const visible = Math.max(1, Math.ceil(chars.length * (i + 1) / revealFrames));
    frames.push(await renderBrat(chars.slice(0, visible).join("")));
  }
  const finalFrame = await renderBrat(text);
  while (frames.length < count) frames.push(finalFrame);
  return frames;
};

module.exports = { renderBrat, renderBratFrames, normalizeText, SIZE, MAX_TEXT };
