import { createAdapter } from "./adapters/index.js";
import { MemoryStore } from "./store.js";
import type {
  AdapterContext,
  PlatformOptions,
  AdapterEventMap,
  BridgeEventMap,
  EmitFn,
  Message,
  Platform,
  PlatformAdapter,
  SessionStore,
} from "./types.js";

export interface BridgeClientOptions {
  platform: Platform;
  /** Defaults to an in-memory store (credentials not persisted). */
  store?: SessionStore;
  /** Platform-specific options, e.g. `{ token }` for Telegram. */
  options?: PlatformOptions;
  /** Injects a custom adapter instead of the built-in one for `platform`. */
  adapter?: PlatformAdapter;
}

type Listener = (...args: never[]) => void;

export class BridgeClient {
  readonly platform: Platform;
  private readonly adapter: PlatformAdapter;
  private readonly store: SessionStore;
  private readonly listeners = new Map<keyof BridgeEventMap, Set<Listener>>();
  private connected = false;

  constructor(options: BridgeClientOptions) {
    this.platform = options.platform;
    this.adapter = options.adapter ?? createAdapter(options.platform, options.options);
    this.store = options.store ?? new MemoryStore();
  }

  on<K extends keyof BridgeEventMap>(event: K, fn: (...args: BridgeEventMap[K]) => void): this {
    let set = this.listeners.get(event);
    if (!set) this.listeners.set(event, (set = new Set()));
    set.add(fn as Listener);
    return this;
  }

  off<K extends keyof BridgeEventMap>(event: K, fn: (...args: BridgeEventMap[K]) => void): this {
    this.listeners.get(event)?.delete(fn as Listener);
    return this;
  }

  /** Underlying platform handle when the adapter exposes one (e.g. the Baileys socket for WhatsApp). */
  get native(): unknown {
    return (this.adapter as { native?: unknown }).native;
  }

  async connect(): Promise<void> {
    if (this.connected) throw new Error("Already connected");
    this.connected = true;
    const ctx: AdapterContext = { store: this.store, emit: this.handleAdapterEvent };
    try {
      await this.adapter.start(ctx);
    } catch (err) {
      this.connected = false;
      throw err;
    }
  }

  async disconnect(): Promise<void> {
    if (!this.connected) return;
    this.connected = false;
    await this.adapter.stop();
  }

  async sendText(chatId: string, text: string): Promise<void> {
    if (!this.connected) throw new Error("Not connected");
    await this.adapter.sendText(chatId, text);
  }

  /** Maps adapter events to public events. `incoming` gets a reply() helper. */
  private readonly handleAdapterEvent: EmitFn = (event, ...args) => {
    if (event === "incoming") {
      const [raw] = args as AdapterEventMap["incoming"];
      const message: Message = {
        ...raw,
        reply: (text) => this.sendText(raw.chatId, text),
      };
      this.dispatch("message", [message]);
      return;
    }
    this.dispatch(event as keyof BridgeEventMap, args as never);
  };

  private dispatch(event: keyof BridgeEventMap, args: unknown[]): void {
    for (const fn of this.listeners.get(event) ?? []) {
      try {
        (fn as (...a: unknown[]) => void)(...args);
      } catch (err) {
        // A failing listener must not break the adapter. Report it, unless it is an "error" listener.
        if (event !== "error") {
          this.dispatch("error", [err instanceof Error ? err : new Error(String(err))]);
        }
      }
    }
  }
}
