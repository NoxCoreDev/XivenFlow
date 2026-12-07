import { test } from "node:test";
import assert from "node:assert/strict";
import { BridgeClient, MemoryStore, SimulatorAdapter } from "../src/index.js";

test("emits qr and waiting_approval, then ready after approval", async () => {
  const adapter = new SimulatorAdapter();
  const client = new BridgeClient({ platform: "simulator", adapter });
  const seen: string[] = [];
  client.on("qr", (qr) => seen.push(`qr:${qr.startsWith("simulator:")}`));
  client.on("waiting_approval", () => seen.push("waiting"));
  client.on("ready", (user) => seen.push(`ready:${user.id}`));

  await client.connect();
  adapter.approve({ id: "u1" });
  await client.disconnect();

  assert.deepEqual(seen, ["qr:true", "waiting", "ready:u1"]);
});

test("delivers incoming messages with a working reply()", async () => {
  const adapter = new SimulatorAdapter();
  const client = new BridgeClient({ platform: "simulator", adapter, store: new MemoryStore() });
  client.on("message", async (m) => {
    if (m.text === "ping") await m.reply("pong");
  });

  await client.connect();
  adapter.receive("chat-1", "alice", "ping");
  await new Promise((r) => setImmediate(r));
  await client.disconnect();

  assert.deepEqual(adapter.outbox, [{ chatId: "chat-1", text: "pong" }]);
});

test("a throwing listener emits error and does not break others", async () => {
  const adapter = new SimulatorAdapter();
  const client = new BridgeClient({ platform: "simulator", adapter });
  const errors: string[] = [];
  let received = 0;
  client.on("message", () => {
    throw new Error("boom");
  });
  client.on("message", () => {
    received++;
  });
  client.on("error", (e) => errors.push(e.message));

  await client.connect();
  adapter.receive("c", "a", "hi");
  await client.disconnect();

  assert.equal(received, 1);
  assert.deepEqual(errors, ["boom"]);
});

test("sendText throws when not connected", async () => {
  const client = new BridgeClient({ platform: "simulator", adapter: new SimulatorAdapter() });
  await assert.rejects(client.sendText("c", "x"), /Not connected/);
});

test("whatsapp without authDir fails explicitly", () => {
  assert.throws(() => new BridgeClient({ platform: "whatsapp" }), /requires options.authDir/);
});
