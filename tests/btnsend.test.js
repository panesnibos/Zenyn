const test = require("node:test");
const assert = require("node:assert/strict");
const { sendInteractive } = require("../lib/btnsend");

const buttons = [
  {
    name: "single_select",
    buttonParamsJson: JSON.stringify({ title: "Pilih", sections: [{ title: "Pilih", rows: [{ title: "A", id: "tbt ok 1" }] }] })
  }
];

const mockClient = () => ({
  user: { id: "628000000000:1@s.whatsapp.net" },
  relayed: null,
  async relayMessage(jid, msg, opts) {
    this.relayed = { jid, msg, opts };
    return { key: { id: "m1" } };
  }
});

test("DM: interactiveMessage dibungkus viewOnceMessage + messageContextInfo", async () => {
  const client = mockClient();
  await sendInteractive(client, "628123@s.whatsapp.net", { text: "halo", footer: "f", interactiveButtons: buttons, mentions: ["628123@s.whatsapp.net"] });

  const inner = client.relayed.msg.viewOnceMessage?.message;
  assert.ok(inner, "harus lewat viewOnceMessage");
  assert.ok(inner.messageContextInfo, "messageContextInfo harus di dalam wrapper");
  assert.equal(inner.interactiveMessage.body.text, "halo");
  assert.equal(inner.interactiveMessage.footer.text, "f");
  assert.equal(inner.interactiveMessage.nativeFlowMessage.buttons.length, 1);
  assert.deepEqual(inner.interactiveMessage.contextInfo.mentionedJid, ["628123@s.whatsapp.net"]);
});

test("DM: node biz + bot; grup: hanya biz", async () => {
  const dm = mockClient();
  await sendInteractive(dm, "628123@s.whatsapp.net", { text: "x", interactiveButtons: buttons });
  assert.deepEqual(dm.relayed.opts.additionalNodes.map((n) => n.tag), ["biz", "bot"]);

  const group = mockClient();
  await sendInteractive(group, "120363@g.us", { text: "x", interactiveButtons: buttons });
  assert.deepEqual(group.relayed.opts.additionalNodes.map((n) => n.tag), ["biz"]);
});

test("tanpa tombol: ditolak", async () => {
  await assert.rejects(sendInteractive(mockClient(), "628123@s.whatsapp.net", { text: "x" }), /Tombol kosong/);
});
