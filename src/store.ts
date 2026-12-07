import type { SessionStore } from "./types.js";

/**
 * In-memory store, for tests and short-lived processes only.
 * Credentials are lost on restart. Use an encrypted store in production.
 */
export class MemoryStore implements SessionStore {
  private readonly data = new Map<string, string>();

  async get(key: string): Promise<string | null> {
    return this.data.get(key) ?? null;
  }

  async set(key: string, value: string): Promise<void> {
    this.data.set(key, value);
  }

  async delete(key: string): Promise<void> {
    this.data.delete(key);
  }
}
