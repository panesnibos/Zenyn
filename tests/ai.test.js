const test = require("node:test");
const assert = require("node:assert");

const llm = require("../lib/agent/llm");
const ai = require("../lib/ai");

test("ai.ask pakai router (AGENT_API_KEY) untuk teks", async () => {
  const original = llm.chat;
  let seen = null;
  llm.chat = async (messages, opts) => {
    seen = { messages, opts };
    return "halo dari router";
  };
  process.env.AGENT_API_KEY = "test-key";
  delete process.env.GEMINI_API_KEY;
  try {
    const out = await ai.ask({ prompt: "hai" });
    assert.strictEqual(out, "halo dari router");
    assert.deepStrictEqual(seen.messages, [{ role: "user", content: "hai" }]);
    assert.strictEqual(ai.isConfigured(), true);
  } finally {
    llm.chat = original;
    delete process.env.AGENT_API_KEY;
  }
});

test("ai.ask tanpa key: jelas bilang belum dikonfigurasi", async () => {
  delete process.env.AGENT_API_KEY;
  delete process.env.GEMINI_API_KEY;
  assert.strictEqual(ai.isConfigured(), false);
  await assert.rejects(ai.ask({ prompt: "hai" }), /belum dikonfigurasi/);
});

test("ai.ask media tanpa GEMINI_API_KEY: minta key", async () => {
  delete process.env.AGENT_API_KEY;
  delete process.env.GEMINI_API_KEY;
  await assert.rejects(
    ai.ask({ prompt: "apa ini", media: { kind: "image", mimetype: "image/jpeg", buffer: Buffer.from([1]) } }),
    /GEMINI_API_KEY/
  );
});
