import { test } from "node:test";
import assert from "node:assert/strict";
import { BridgeClient } from "../src/index.js";

/** Fake Bot API: getMe answers at once; getUpdates returns queued updates, else waits until aborted. */
function fakeTelegram() {
  const calls: { method: string; body: any }[] = [];
  const queue: unknown[] = [];
  const fetchImpl = (async (url: string, init: any) => {
    const method = url.split("/").pop()!;
    const body = JSON.parse(init.body);
    calls.push({ method, body });
    if (method === "getMe") return json({ ok: true, result: { id: 42, first_name: "XivenBot" } });
    if (method === "sendMessage") return json({ ok: true, result: { message_id: 1 } });
    if (method === "getUpdates") {
      if (queue.length) return json({ ok: true, result: queue.splice(0) });
      await new Promise((_, reject) =>
        init.signal.addEventListener("abort", () => reject(Object.assign(new Error("aborted"), { name: "AbortError" }))),
      );
    }
    return json({ ok: false, description: "unknown" }, 404);
  }) as unknown as typeof fetch;
  return { fetch: fetchImpl, calls, queue };
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

test("telegram: ready after getMe, receives a message and replies", async () => {
  const fake = fakeTelegram();
  const client = new BridgeClient({
    platform: "telegram",
    options: { token: "123:abc", apiBase: "https://example.test", fetch: fake.fetch },
  });
  const events: string[] = [];
  client.on("ready", (u) => events.push(`ready:${u.id}:${u.name}`));
  client.on("message", async (m) => {
    events.push(`msg:${m.chatId}:${m.text}`);
    if (m.text === "ping") await m.reply("pong");
  });

  fake.queue.push({
    update_id: 10,
    message: { message_id: 7, date: 1700000000, text: "ping", chat: { id: 555 }, from: { id: 9 } },
  });

  await client.connect();
  await waitFor(() => events.includes("msg:555:ping") && fake.calls.some((c) => c.method === "sendMessage"));
  await client.disconnect();

  assert.deepEqual(events.slice(0, 2), ["ready:42:XivenBot", "msg:555:ping"]);
  const send = fake.calls.find((c) => c.method === "sendMessage");
  assert.deepEqual(send?.body, { chat_id: "555", text: "pong" });
  const poll = fake.calls.find((c) => c.method === "getUpdates");
  assert.equal(poll?.body.allowed_updates[0], "message");
});

test("telegram: requires a token", () => {
  assert.throws(() => new BridgeClient({ platform: "telegram" }), /requires options.token/);
});

async function waitFor(cond: () => boolean, timeoutMs = 2000): Promise<void> {
  const start = Date.now();
  while (!cond()) {
    if (Date.now() - start > timeoutMs) throw new Error("waitFor timed out");
    await new Promise((r) => setTimeout(r, 5));
  }
}
