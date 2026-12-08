// lib/btnsend.js — kirim tombol/daftar WhatsApp dalam format klasik.
//
// Kenapa klasik: interactiveMessage + nativeFlowMessage tidak lagi dirender di
// banyak client WhatsApp (relayMessage sukses tapi pesan tidak tampil). Template
// lama buttonsMessage/listMessage masih dirender di Android/iOS/Web/Desktop.
// Pesan klasik dikirim TANPA quoted — beberapa client menolak render tombol
// kalau pesannya dianggap reply.
const { generateWAMessageFromContent } = require("@whiskeysockets/baileys");
const { isGroup } = require("./interactivepayload");

const parse = (raw) => {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
};

const collect = (payload) => {
  const quick = [];
  const lists = [];
  const flows = [];
  for (const btn of payload.interactiveButtons || payload.buttons || []) {
    const params = parse(btn?.buttonParamsJson) || {};
    if (btn.name === "single_select") lists.push({ title: params.title || "", sections: params.sections || [] });
    else if (!btn.name || btn.name === "quick_reply") {
      quick.push({ buttonId: params.id || btn.id, buttonText: params.display_text || btn.text || params.id });
    } else flows.push(btn);
  }
  return { quick, lists, flows };
};

const bizNode = (kind) => {
  if (kind === "list") {
    return { tag: "biz", attrs: {}, content: [{ tag: "list", attrs: { v: "2", type: "product_list" } }] };
  }
  return {
    tag: "biz",
    attrs: {},
    content: [
      {
        tag: "interactive",
        attrs: { type: "native_flow", v: "1" },
        content: [{ tag: "native_flow", attrs: { v: "9", name: "mixed" } }]
      }
    ]
  };
};

const nodes = (jid, kind) => {
  const list = [bizNode(kind)];
  // DM butuh node bot supaya tombol/daftar dirender.
  if (!isGroup(jid)) list.push({ tag: "bot", attrs: { biz_bot: "1" } });
  return list;
};

const relay = async (client, jid, content, kind) => {
  const full = generateWAMessageFromContent(jid, content, { userJid: client.user?.id });
  await client.relayMessage(jid, full.message, {
    messageId: full.key.id,
    additionalNodes: nodes(jid, kind)
  });
  return full.key;
};

const sendClassicList = (client, jid, payload, list) => {
  const sections = list.sections.map((section) => ({
    title: section.title || "",
    rows: (section.rows || []).map((row) => ({
      title: row.title || "",
      description: row.description || "",
      rowId: row.id || row.rowId
    }))
  }));
  const content = {
    listMessage: {
      title: list.title || payload.title || "Menu",
      description: payload.text || "",
      buttonText: "Buka Daftar",
      listType: 2,
      sections
    }
  };
  return relay(client, jid, content, "list");
};

const sendClassicButtons = (client, jid, payload, quick) => {
  const content = {
    buttonsMessage: {
      contentText: payload.text || "",
      headerType: 1,
      buttons: quick.slice(0, 3).map((b) => ({
        buttonId: b.buttonId,
        buttonText: { displayText: b.buttonText },
        type: 1
      }))
    }
  };
  const footer = payload.footer || payload.tip;
  if (footer) content.buttonsMessage.footerText = footer;
  return relay(client, jid, content, "buttons");
};

// Jalur cadangan untuk tombol yang tidak punya padanan klasik (cta_url, dll).
const sendNativeFlow = (client, jid, payload, flows) => {
  const message = {
    nativeFlowMessage: { buttons: flows },
    body: { text: payload.text || "" }
  };
  const footer = payload.footer || payload.tip;
  if (footer) message.footer = { text: footer };
  const content = {
    viewOnceMessage: {
      message: {
        messageContextInfo: { deviceListMetadata: {}, deviceListMetadataVersion: 2 },
        interactiveMessage: message
      }
    }
  };
  return relay(client, jid, content, "buttons");
};

const sendInteractive = async (client, jid, payload) => {
  const { quick, lists, flows } = collect(payload);
  const sent = [];

  for (const list of lists) sent.push(await sendClassicList(client, jid, payload, list));
  if (quick.length) sent.push(await sendClassicButtons(client, jid, payload, quick));
  if (!lists.length && !quick.length && flows.length) sent.push(await sendNativeFlow(client, jid, payload, flows));

  if (!sent.length) throw new Error("Tombol kosong");
  return sent.at(-1);
};

module.exports = { sendInteractive, collect, nodes };
