const test = require("node:test");
const assert = require("node:assert");

const ai = require("../lib/ai");

test("ai.isConfigured hanya memakai GEMINI_API_KEY", () => {
  const geminiKey = process.env.GEMINI_API_KEY;
  const routerKey = process.env.AGENT_API_KEY;
  delete process.env.GEMINI_API_KEY;
  process.env.AGENT_API_KEY = "test-key";
  try {
    assert.strictEqual(ai.isConfigured(), false);
    process.env.GEMINI_API_KEY = "gemini-test-key";
    assert.strictEqual(ai.isConfigured(), true);
  } finally {
    if (geminiKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = geminiKey;
    if (routerKey === undefined) delete process.env.AGENT_API_KEY;
    else process.env.AGENT_API_KEY = routerKey;
  }
});

test("ai.ask tanpa GEMINI_API_KEY menolak walau router key tersedia", async () => {
  const geminiKey = process.env.GEMINI_API_KEY;
  const routerKey = process.env.AGENT_API_KEY;
  delete process.env.GEMINI_API_KEY;
  process.env.AGENT_API_KEY = "test-key";
  try {
    assert.strictEqual(ai.isConfigured(), false);
    await assert.rejects(ai.ask({ prompt: "hai" }), /belum dikonfigurasi/);
  } finally {
    if (geminiKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = geminiKey;
    if (routerKey === undefined) delete process.env.AGENT_API_KEY;
    else process.env.AGENT_API_KEY = routerKey;
  }
});

test("ai.ask media tanpa GEMINI_API_KEY: minta key", async () => {
  const geminiKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  try {
    await assert.rejects(
      ai.ask({ prompt: "apa ini", media: { kind: "image", mimetype: "image/jpeg", buffer: Buffer.from([1]) } }),
      /AI belum dikonfigurasi/
    );
  } finally {
    if (geminiKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = geminiKey;
  }
});
