import type { SessionStore } from "../types.js";

/**
 * Baileys auth state backed by any SessionStore (here: the encrypted store).
 * Mirrors Baileys' own useMultiFileAuthState: same keys, same JSON encoding (BufferJSON).
 */
export async function makeStoreAuthState(store: SessionStore, baileys: any) {
  const { initAuthCreds, BufferJSON, proto } = baileys;

  const read = async (name: string): Promise<any> => {
    const raw = await store.get(name);
    return raw === null ? null : JSON.parse(raw, BufferJSON.reviver);
  };
  const write = (name: string, value: unknown) => store.set(name, JSON.stringify(value, BufferJSON.replacer));

  const creds = (await read("creds.json")) ?? initAuthCreds();

  return {
    state: {
      creds,
      keys: {
        get: async (type: string, ids: string[]) => {
          const data: Record<string, any> = {};
          await Promise.all(
            ids.map(async (id) => {
              let value = await read(`${type}-${id}.json`);
              if (type === "app-state-sync-key" && value) {
                value = proto.Message.AppStateSyncKeyData.fromObject(value);
              }
              if (value !== null && value !== undefined) data[id] = value;
            }),
          );
          return data;
        },
        set: async (data: Record<string, Record<string, unknown>>) => {
          const ops: Promise<void>[] = [];
          for (const type in data) {
            for (const id in data[type]) {
              const value = data[type][id];
              const name = `${type}-${id}.json`;
              ops.push(value ? write(name, value) : store.delete(name));
            }
          }
          await Promise.all(ops);
        },
      },
    },
    saveCreds: () => write("creds.json", creds),
  };
}
