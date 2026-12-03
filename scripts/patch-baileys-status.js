const fs = require("fs");
const path = require("path");

const pkgPath = require.resolve("@whiskeysockets/baileys/package.json");
const pkg = require(pkgPath);
if (pkg.version !== "7.0.0-rc14") throw new Error(`Baileys status patch expects 7.0.0-rc14, found ${pkg.version}`);

const file = path.join(path.dirname(pkgPath), "lib/Socket/messages-recv.js");
const source = fs.readFileSync(file, "utf8");
if (source.includes("ws.on('CB:status'")) {
  console.log("Baileys status ACK patch already applied");
  process.exit(0);
}

const marker = "    const offlineNodeProcessor = makeOfflineNodeProcessor(new Map([\n        ['message', handleMessage],\n        ['call', handleCall],\n        ['receipt', handleReceipt],\n        ['notification', handleNotification]\n    ]), {";
const handlerMarker = "    const handleNotification = async (node) => {";
const listener = "    ws.on('CB:notification', async (node) => {\n        await processNode('notification', node, 'handling notification', handleNotification);\n    });";
if (!source.includes(marker) || !source.includes(handlerMarker) || !source.includes(listener)) {
  throw new Error("Baileys rc14 source changed; status patch not applied");
}

let patched = source.replace(marker, "    const offlineNodeProcessor = makeOfflineNodeProcessor(new Map([\n        ['message', handleMessage],\n        ['call', handleCall],\n        ['receipt', handleReceipt],\n        ['notification', handleNotification],\n        ['status', handleStatus]\n    ]), {");
const handleStatus = "    const handleStatus = async (node) => {\n        try {\n            await sendMessageAck(node);\n        }\n        catch (error) {\n            onUnexpectedError(error, 'acking status stanza');\n        }\n    };\n";
patched = patched.replace(handlerMarker, handleStatus + handlerMarker);
patched = patched.replace(listener, listener + "\n    ws.on('CB:status', async (node) => {\n        await processNode('status', node, 'acking status stanza', handleStatus).catch(error => onUnexpectedError(error, 'acking status stanza'));\n    });");
if (!patched.includes("['status', handleStatus]") || !patched.includes("ws.on('CB:status'")) {
  throw new Error("Baileys status patch verification failed");
}
fs.writeFileSync(file, patched);
console.log("Applied Baileys rc14 top-level status ACK patch");
