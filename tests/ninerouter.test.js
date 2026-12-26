const test = require("node:test");
const assert = require("node:assert/strict");
const { _aggregate, _tokensOf, dayKey } = require("../lib/ninerouter");

test("9router stats: day WIB total/key, lifetime model sorted, no raw keys", () => {
  const rows = [
    { timestamp: "2026-12-03T02:00:00.000Z", model: "combo-a", connectionId: "conn-a", apiKey: "secret-one", promptTokens: 100, completionTokens: 20, tokens: '{"prompt_tokens":100,"completion_tokens":20}' },
    { timestamp: "2026-12-03T03:00:00.000Z", model: "combo-b", connectionId: "conn-b", apiKey: "secret-two", promptTokens: 10, completionTokens: 5, tokens: '{"prompt_tokens":10,"completion_tokens":5}' },
    { timestamp: "2026-12-03T04:00:00.000Z", model: "combo-a", connectionId: "conn-a", apiKey: "secret-one", promptTokens: 50, completionTokens: 5, tokens: '{"prompt_tokens":50,"completion_tokens":5}' },
    { timestamp: "2026-12-02T03:00:00.000Z", model: "old-model", connectionId: "conn-a", apiKey: "secret-one", promptTokens: 999, completionTokens: 1, tokens: '{"prompt_tokens":999,"completion_tokens":1}' }
  ];
  const result = _aggregate({
    rows,
    keys: [
      { key: "secret-one", name: "llmgw-import" },
      { key: "secret-two", name: "demo1" }
    ],
    combos: [{ name: "combo-a", models: ["model-one"] }]
  }, new Date("2026-12-03T05:00:00.000Z"));
  assert.equal(result.date, "2026-12-03");
  assert.deepEqual(result.total, { requests: 3, prompt: 160, completion: 30, tokens: 190 });
  assert.equal(result.keys[0].name, "llmgw-import");
  assert.equal(result.keys[0].tokens, 175);
  assert.equal(result.keys[0].requests, 2);
  assert.equal(result.keys[1].tokens, 15);
  assert.deepEqual(result.models.map((m) => [m.kind, m.model, m.tokens]), [
    ["model", "old-model", 1000],
    ["combo", "combo-a", 175],
    ["model", "combo-b", 15]
  ]);
  assert.doesNotMatch(JSON.stringify(result), /secret-/);
});

test("9router stats: use token JSON first, fall back to columns", () => {
  assert.deepEqual(_tokensOf({ promptTokens: 9, completionTokens: 4, tokens: "invalid" }), { prompt: 9, completion: 4 });
  assert.deepEqual(_tokensOf({ promptTokens: 9, completionTokens: 4, tokens: '{"input_tokens":3,"output_tokens":2}' }), { prompt: 3, completion: 2 });
});

test("9router stats: day boundary uses Asia/Jakarta", () => {
  assert.equal(dayKey(new Date("2026-12-02T17:00:00.000Z")), "2026-12-03");
});
