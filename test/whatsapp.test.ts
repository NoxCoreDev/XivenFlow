import { test } from "node:test";
import assert from "node:assert/strict";
import { WhatsAppAdapter } from "../src/adapters/whatsapp.js";
import { BridgeClient } from "../src/index.js";

/** Fake Baileys socket: records every call so the mapping can be checked without a network. */
function fakeSock() {
  const calls: { fn: string; args: unknown[] }[] = [];
  const record = (fn: string) => async (...args: unknown[]) => {
    calls.push({ fn, args });
    return { ok: true };
  };
  return {
    calls,
    sendMessage: record("sendMessage"),
    groupCreate: record("groupCreate"),
    groupMetadata: record("groupMetadata"),
    groupParticipantsUpdate: record("groupParticipantsUpdate"),
    groupLeave: record("groupLeave"),
    communityCreate: record("communityCreate"),
    sendPresenceUpdate: record("sendPresenceUpdate"),
    fetchBlocklist: record("fetchBlocklist"),
    updateBlockStatus: record("updateBlockStatus"),
  };
}

function connected(): { client: BridgeClient; sock: ReturnType<typeof fakeSock> } {
  const sock = fakeSock();
  const adapter = new WhatsAppAdapter({ authDir: "/tmp/unused" });
  (adapter as any).sock = sock; // skip start(): tests the mapping only
  const client = new BridgeClient({ platform: "whatsapp", options: { authDir: "/tmp/unused" }, adapter });
  return { client, sock };
}

test("whatsapp: sendMedia maps to Baileys content keys", async () => {
  const { client, sock } = connected();
  await client.sendMedia("123@s.whatsapp.net", { type: "image", media: { url: "https://x/y.jpg" }, caption: "yo" });
  assert.deepEqual(sock.calls[0], {
    fn: "sendMessage",
    args: ["123@s.whatsapp.net", { image: { url: "https://x/y.jpg" }, caption: "yo", fileName: undefined, mimetype: undefined }],
  });
});

test("whatsapp: audio defaults ptt to false", async () => {
  const { client, sock } = connected();
  await client.sendMedia("c", { type: "audio", media: Buffer.from([1]) });
  assert.equal((sock.calls[0].args[1] as any).ptt, false);
});

test("whatsapp: react and deleteMessage pass the key", async () => {
  const { client, sock } = connected();
  await client.react("c@g.us", { id: "ABC", fromMe: false, participant: "p@s.whatsapp.net" }, "👍");
  await client.deleteMessage("c@g.us", { id: "ABC", fromMe: true });
  assert.deepEqual(sock.calls[0].args[1], {
    react: { text: "👍", key: { remoteJid: "c@g.us", id: "ABC", fromMe: false, participant: "p@s.whatsapp.net" } },
  });
  assert.deepEqual(sock.calls[1].args[1], { delete: { remoteJid: "c@g.us", id: "ABC", fromMe: true } });
});

test("whatsapp: poll and group calls", async () => {
  const { client, sock } = connected();
  await client.sendPoll("c", { name: "Q?", values: ["a", "b"] });
  await client.groupCreate("Équipe", ["1@s.whatsapp.net"]);
  await client.groupParticipantsUpdate("g@g.us", ["2@s.whatsapp.net"], "add");
  await client.groupLeave("g@g.us");
  assert.deepEqual(sock.calls[0].args[1], { poll: { name: "Q?", values: ["a", "b"], selectableCount: 1 } });
  assert.equal(sock.calls[1].fn, "groupCreate");
  assert.deepEqual(sock.calls[2].args, ["g@g.us", ["2@s.whatsapp.net"], "add"]);
  assert.equal(sock.calls[3].fn, "groupLeave");
});

test("telegram: rich features are refused with a clear error", async () => {
  const client = new BridgeClient({ platform: "simulator" });
  await assert.rejects(client.groupCreate("x", []), /"groupCreate" is not supported on simulator/);
});

test("whatsapp: calls before connect fail clearly", async () => {
  const client = new BridgeClient({ platform: "whatsapp", options: { authDir: "/tmp/unused" }, adapter: new WhatsAppAdapter({ authDir: "/tmp/unused" }) });
  await assert.rejects(client.sendMedia("c", { type: "image", media: Buffer.from([]) }), /Not connected/);
});

test("whatsapp: community, presence and block calls delegate to the socket", async () => {
  const { client, sock } = connected();
  await client.communityCreate("Club", "Bienvenue");
  await client.sendPresence("composing", "c@s.whatsapp.net");
  await client.updateBlockStatus("x@s.whatsapp.net", "block");
  await client.fetchBlocklist();
  assert.deepEqual(sock.calls[0].args, ["Club", "Bienvenue"]);
  assert.deepEqual(sock.calls[1].args, ["composing", "c@s.whatsapp.net"]);
  assert.deepEqual(sock.calls[2].args, ["x@s.whatsapp.net", "block"]);
  assert.equal(sock.calls[3].fn, "fetchBlocklist");
});
