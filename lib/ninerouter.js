// lib/ninerouter.js — read-only usage stats from local 9Router SQLite database.
const { execFileSync } = require("child_process");
const path = require("path");

const DB_PATH = process.env.NINEROUTER_DB || "/root/.9router/db/data.sqlite";
const WibDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit"
});
const dayKey = (date = new Date()) => WibDay.format(date);
const tokensOf = (row) => {
  let details = {};
  try { details = JSON.parse(row.tokens || "{}"); } catch {}
  return {
    prompt: Number(details.prompt_tokens ?? details.input_tokens ?? row.promptTokens ?? 0),
    completion: Number(details.completion_tokens ?? details.output_tokens ?? row.completionTokens ?? 0)
  };
};

const readRows = (dbPath) => {
  const result = execFileSync("python3", ["-c", [
    "import json, sqlite3, sys",
    "p = sys.argv[1]",
    "db = sqlite3.connect('file:' + p + '?mode=ro', uri=True, timeout=5)",
    "db.row_factory = sqlite3.Row",
    "rows = db.execute('SELECT timestamp, model, connectionId, apiKey, promptTokens, completionTokens, tokens FROM usageHistory ORDER BY id ASC').fetchall()",
    "keys = db.execute('SELECT key, name FROM apiKeys WHERE isActive = 1').fetchall()",
    "combos = db.execute('SELECT name, models FROM combos').fetchall()",
    "print(json.dumps({'rows': [dict(r) for r in rows], 'keys': [dict(r) for r in keys], 'combos': [dict(r) for r in combos]}))",
    "db.close()"
  ].join("\n"), path.resolve(DB_PATH)], {
    encoding: "utf8", timeout: 15000, maxBuffer: 8 * 1024 * 1024
  });
  return JSON.parse(result);
};

const aggregate = (source, date = new Date()) => {
  const rows = Array.isArray(source) ? source : source.rows;
  const combos = Array.isArray(source) ? [] : source.combos;
  const keyNames = new Map((source.keys || []).map((key) => [key.key, key.name]).filter(([key, name]) => key && name));
  const comboNames = new Set((combos || []).map((combo) => combo.name).filter(Boolean));
  const daily = { requests: 0, prompt: 0, completion: 0, byKey: new Map() };
  const models = new Map();
  const today = dayKey(date);

  for (const row of rows) {
    const tokenCount = tokensOf(row);
    const count = tokenCount.prompt + tokenCount.completion;
    if (!Number.isFinite(count) || count < 0) continue;

    const model = row.model || "unknown";
    const isCombo = comboNames.has(model);
    const label = `${isCombo ? "combo" : "model"}:${model}`;
    const modelTotal = models.get(label) || { model, kind: isCombo ? "combo" : "model", prompt: 0, completion: 0, requests: 0 };
    modelTotal.prompt += tokenCount.prompt;
    modelTotal.completion += tokenCount.completion;
    modelTotal.requests++;
    models.set(label, modelTotal);

    if (!String(row.timestamp || "").startsWith(today)) continue;
    daily.requests++;
    daily.prompt += tokenCount.prompt;
    daily.completion += tokenCount.completion;
    const keyId = row.apiKey ? `key:${row.apiKey}` : row.connectionId ? `connection:${row.connectionId}` : "unknown";
    const currentKey = daily.byKey.get(keyId) || {
      name: row.apiKey ? (keyNames.get(row.apiKey) || "API key") : row.connectionId ? `Account ${row.connectionId.slice(0, 8)}` : "Unknown",
      requests: 0, prompt: 0, completion: 0
    };
    currentKey.requests++;
    currentKey.prompt += tokenCount.prompt;
    currentKey.completion += tokenCount.completion;
    daily.byKey.set(keyId, currentKey);
  }

  const sortedKeys = [...daily.byKey.values()]
    .map((item) => ({ ...item, tokens: item.prompt + item.completion }))
    .sort((a, b) => b.tokens - a.tokens);
  for (let i = 0; i < sortedKeys.length; i++) {
    if (sortedKeys[i].name === "API key" || sortedKeys[i].name === "Unknown") sortedKeys[i].name = `Key ${i + 1}`;
  }
  return {
    date: today,
    total: { requests: daily.requests, prompt: daily.prompt, completion: daily.completion, tokens: daily.prompt + daily.completion },
    keys: sortedKeys,
    models: [...models.values()]
      .map((item) => ({ ...item, tokens: item.prompt + item.completion }))
      .sort((a, b) => b.tokens - a.tokens)
  };
};

const usage = (date = new Date()) => aggregate(readRows(path.resolve(DB_PATH)), date);

module.exports = { usage, dayKey, _tokensOf: tokensOf, _aggregate: aggregate };
