import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { EncryptedFileStore } from "../src/encrypted-store.js";

async function tempDir(): Promise<string> {
  return mkdtemp(join(tmpdir(), "xivenflow-store-"));
}

test("encrypted store: round-trip, delete, survives reopen", async () => {
  const dir = await tempDir();
  try {
    const store = await EncryptedFileStore.open(dir, "correct horse");
    await store.set("creds.json", '{"a":1}');
    assert.equal(await store.get("creds.json"), '{"a":1}');
    assert.equal(await store.get("missing"), null);

    const reopened = await EncryptedFileStore.open(dir, "correct horse");
    assert.equal(await reopened.get("creds.json"), '{"a":1}');

    await reopened.delete("creds.json");
    assert.equal(await reopened.get("creds.json"), null);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("encrypted store: wrong passphrase is refused", async () => {
  const dir = await tempDir();
  try {
    const store = await EncryptedFileStore.open(dir, "right");
    await store.set("k", "secret-value");
    const wrong = await EncryptedFileStore.open(dir, "wrong");
    await assert.rejects(wrong.get("k"), /Wrong passphrase/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("encrypted store: nothing readable on disk", async () => {
  const dir = await tempDir();
  try {
    const store = await EncryptedFileStore.open(dir, "pw");
    await store.set("creds.json", "PLAINTEXT-MARKER-123");
    for (const name of await readdir(dir)) {
      if (name === "salt") continue;
      const raw = await readFile(join(dir, name));
      assert.equal(raw.includes("PLAINTEXT-MARKER-123"), false, `${name} leaks plaintext`);
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("encrypted store: requires a passphrase", async () => {
  await assert.rejects(EncryptedFileStore.open(await tempDir(), ""), /requires a passphrase/);
});
