import { createCipheriv, createDecipheriv, createHash, randomBytes, scrypt } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { SessionStore } from "./types.js";

const IV_BYTES = 12;
const TAG_BYTES = 16;

function deriveKey(passphrase: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scrypt(passphrase, salt, 32, { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (err, key) => (err ? reject(err) : resolve(key))),
  );
}

/**
 * Session store on disk, encrypted with AES-256-GCM (node:crypto).
 * The key comes from a passphrase through scrypt, with a random salt kept in `<dir>/salt`.
 * Each entry is one file named by the SHA-256 of its key, so names leak nothing.
 */
export class EncryptedFileStore implements SessionStore {
  private constructor(
    private readonly dir: string,
    private readonly key: Buffer,
  ) {}

  static async open(dir: string, passphrase: string): Promise<EncryptedFileStore> {
    if (!passphrase) throw new Error("EncryptedFileStore requires a passphrase");
    await mkdir(dir, { recursive: true, mode: 0o700 });
    const saltPath = join(dir, "salt");
    let salt: Buffer;
    try {
      salt = await readFile(saltPath);
    } catch {
      salt = randomBytes(16);
      await writeFile(saltPath, salt, { mode: 0o600 });
    }
    return new EncryptedFileStore(dir, await deriveKey(passphrase, salt));
  }

  async get(key: string): Promise<string | null> {
    let raw: Buffer;
    try {
      raw = await readFile(this.fileFor(key));
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw err;
    }
    const entry = JSON.parse(decrypt(raw, this.key).toString("utf8")) as { k: string; v: string };
    if (entry.k !== key) throw new Error("Session store entry does not match its key");
    return entry.v;
  }

  async set(key: string, value: string): Promise<void> {
    const file = this.fileFor(key);
    const tmp = `${file}.tmp`;
    await writeFile(tmp, encrypt(Buffer.from(JSON.stringify({ k: key, v: value }), "utf8"), this.key), { mode: 0o600 });
    await rename(tmp, file);
  }

  async delete(key: string): Promise<void> {
    await rm(this.fileFor(key), { force: true });
  }

  private fileFor(key: string): string {
    return join(this.dir, `${createHash("sha256").update(key).digest("hex")}.enc`);
  }
}

function encrypt(plain: Buffer, key: Buffer): Buffer {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const body = Buffer.concat([cipher.update(plain), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]);
}

function decrypt(raw: Buffer, key: Buffer): Buffer {
  try {
    const iv = raw.subarray(0, IV_BYTES);
    const tag = raw.subarray(IV_BYTES, IV_BYTES + TAG_BYTES);
    const body = raw.subarray(IV_BYTES + TAG_BYTES);
    const decipher = createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(body), decipher.final()]);
  } catch {
    throw new Error("Wrong passphrase or corrupted session store");
  }
}
