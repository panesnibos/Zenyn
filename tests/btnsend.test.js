const test = require("node:test");
const assert = require("node:assert/strict");
const { sendInteractive, collect } = require("../lib/btnsend");

const select = {
  name: "single_select",
  buttonParamsJson: JSON.stringify({
    title: "Pilih",
    sections: [{ title: "Pilih", rows: [{ title: "A", id: "tbt ok 1" }, { title: "B", description: "kedua", id: "tbt ok 2" }] }]
  })
};
const quick = { name: "quick_reply", buttonParamsJson: JSON.stringify({ display_text: "Tes Quick", id: "tbt quick" }) };
const cta = { name: "cta_url", buttonParamsJson: JSON.stringify({ display_text: "Join", url: "https://x.test" }) };

const mockClient = () => ({
  user: { id: "628000000000:1@s.whatsapp.net" },
  relays: [],
  async relayMessage(jid, msg, opts) {
    this.relays.push({ jid, msg, opts });
    return { key: { id: `m${this.relays.length}` } };
  }
});

test("collect: pisahkan quick, single_select, dan cta", () => {
  const out = collect({ interactiveButtons: [select, quick, cta] });
  assert.equal(out.lists.length, 1);
  assert.deepEqual(out.quick, [{ buttonId: "tbt quick", buttonText: "Tes Quick" }]);
  assert.equal(out.flows.length, 1);
});

test("DM: single_select jadi listMessage klasik, quick_reply jadi buttonsMessage", async () => {
  const client = mockClient();
  await sendInteractive(client, "628123@s.whatsapp.net", { text: "halo", footer: "f", interactiveButtons: [select, quick] });

  assert.equal(client.relays.length, 2);
  const [list, buttons] = client.relays;

  assert.ok(list.msg.listMessage, "pesan pertama harus listMessage klasik");
  assert.equal(list.msg.listMessage.sections[0].rows[1].rowId, "tbt ok 2");
  assert.deepEqual(list.opts.additionalNodes.map((n) => n.tag), ["biz", "bot"]);
  assert.equal(list.opts.additionalNodes[0].content[0].tag, "list");

  assert.ok(buttons.msg.buttonsMessage, "pesan kedua harus buttonsMessage klasik");
  assert.equal(buttons.msg.buttonsMessage.buttons[0].buttonId, "tbt quick");
  assert.equal(buttons.msg.buttonsMessage.footerText, "f");
  assert.ok(!buttons.msg.viewOnceMessage, "klasik tidak pakai viewOnce");
  assert.deepEqual(buttons.opts.additionalNodes.map((n) => n.tag), ["biz", "bot"]);
});

test("grup: tanpa node bot", async () => {
  const client = mockClient();
  await sendInteractive(client, "120363@g.us", { text: "x", interactiveButtons: [quick] });
  assert.deepEqual(client.relays[0].opts.additionalNodes.map((n) => n.tag), ["biz"]);
});

test("cta_url saja: jatuh ke native flow (viewOnceMessage) sebagai cadangan", async () => {
  const client = mockClient();
  await sendInteractive(client, "628123@s.whatsapp.net", { text: "x", interactiveButtons: [cta] });
  const inner = client.relays[0].msg.viewOnceMessage?.message;
  assert.ok(inner?.interactiveMessage?.nativeFlowMessage?.buttons.length);
});

test("tanpa tombol: ditolak", async () => {
  await assert.rejects(sendInteractive(mockClient(), "628123@s.whatsapp.net", { text: "x" }), /Tombol kosong/);
});
