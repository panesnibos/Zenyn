// lib/btnsend.js — kirim pesan interactive (native flow) dengan bentuk yang benar-benar
// dirender WhatsApp. baileys_helper mengirim interactiveMessage top-level, dan WhatsApp
// menganggap tombolnya nonaktif. Bentuk yang dirender: interactiveMessage dibungkus
// viewOnceMessage dengan messageContextInfo DI DALAM wrapper.
const { generateWAMessageFromContent } = require("@whiskeysockets/baileys");
const { isGroup } = require("./interactivepayload");

const nodes = (jid) => {
  const list = [
    {
      tag: "biz",
      attrs: {},
      content: [
        {
          tag: "interactive",
          attrs: { type: "native_flow", v: "1" },
          content: [{ tag: "native_flow", attrs: { v: "9", name: "mixed" } }]
        }
      ]
    }
  ];
  // DM butuh node bot supaya tombol interaktif dirender.
  if (!isGroup(jid)) list.push({ tag: "bot", attrs: { biz_bot: "1" } });
  return list;
};

const interactiveOf = (payload) => {
  const message = {
    nativeFlowMessage: { buttons: payload.interactiveButtons || payload.buttons || [] }
  };
  if (payload.text) message.body = { text: payload.text };
  const footer = payload.footer || payload.tip;
  if (footer) message.footer = { text: footer };
  if (payload.title) message.header = { title: payload.title, hasMediaAttachment: false };
  if (Array.isArray(payload.mentions) && payload.mentions.length) {
    message.contextInfo = { mentionedJid: [...new Set(payload.mentions)] };
  }
  return message;
};

const sendInteractive = async (client, jid, payload, options = {}) => {
  const buttons = payload.interactiveButtons || payload.buttons || [];
  if (!buttons.length) throw new Error("Tombol kosong");

  const content = {
    viewOnceMessage: {
      message: {
        messageContextInfo: { deviceListMetadata: {}, deviceListMetadataVersion: 2 },
        interactiveMessage: interactiveOf(payload)
      }
    }
  };

  const full = generateWAMessageFromContent(jid, content, {
    userJid: client.user?.id,
    quoted: options.quoted
  });
  await client.relayMessage(jid, full.message, {
    messageId: full.key.id,
    additionalNodes: nodes(jid)
  });
  return full.key;
};

module.exports = { sendInteractive, nodes };
