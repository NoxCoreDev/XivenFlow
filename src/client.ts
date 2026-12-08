import { createAdapter } from "./adapters/index.js";
import { MemoryStore } from "./store.js";
import type {
  AdapterContext,
  BlockAction,
  GroupAction,
  PresenceType,
  MediaInput,
  MessageKey,
  PollInput,
  PlatformOptions,
  AdapterEventMap,
  BridgeEventMap,
  EmitFn,
  Message,
  Platform,
  PlatformAdapter,
  RichFeatures,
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

  /** Sends an image, video, audio or document. Not every platform supports it. */
  async sendMedia(chatId: string, input: MediaInput): Promise<void> {
    await this.feature("sendMedia").call(this.adapter, chatId, input);
  }

  /** Reacts to a message with an emoji (empty string removes the reaction). */
  async react(chatId: string, key: MessageKey, emoji: string): Promise<void> {
    await this.feature("react").call(this.adapter, chatId, key, emoji);
  }

  async sendPoll(chatId: string, poll: PollInput): Promise<void> {
    await this.feature("sendPoll").call(this.adapter, chatId, poll);
  }

  async deleteMessage(chatId: string, key: MessageKey): Promise<void> {
    await this.feature("deleteMessage").call(this.adapter, chatId, key);
  }

  async groupCreate(subject: string, participants: string[]): Promise<unknown> {
    return this.feature("groupCreate").call(this.adapter, subject, participants);
  }

  async groupMetadata(jid: string): Promise<unknown> {
    return this.feature("groupMetadata").call(this.adapter, jid);
  }

  async groupParticipantsUpdate(jid: string, participants: string[], action: GroupAction): Promise<unknown> {
    return this.feature("groupParticipantsUpdate").call(this.adapter, jid, participants, action);
  }

  async groupLeave(jid: string): Promise<void> {
    await this.feature("groupLeave").call(this.adapter, jid);
  }

  /** Creates a community. */
  async communityCreate(subject: string, body: string): Promise<unknown> {
    return this.feature("communityCreate").call(this.adapter, subject, body);
  }

  async communityLeave(id: string): Promise<void> {
    await this.feature("communityLeave").call(this.adapter, id);
  }

  /** Creates a newsletter (channel). */
  async newsletterCreate(name: string, description?: string): Promise<unknown> {
    return this.feature("newsletterCreate").call(this.adapter, name, description);
  }

  async newsletterMetadata(type: "invite" | "jid", key: string): Promise<unknown> {
    return this.feature("newsletterMetadata").call(this.adapter, type, key);
  }

  async newsletterFollow(jid: string): Promise<void> {
    await this.feature("newsletterFollow").call(this.adapter, jid);
  }

  async newsletterUnfollow(jid: string): Promise<void> {
    await this.feature("newsletterUnfollow").call(this.adapter, jid);
  }

  async newsletterDelete(jid: string): Promise<void> {
    await this.feature("newsletterDelete").call(this.adapter, jid);
  }

  /** Sends a presence update (online, typing, recording...). */
  async sendPresence(type: PresenceType, toJid?: string): Promise<void> {
    await this.feature("sendPresence").call(this.adapter, type, toJid);
  }

  async updateProfileName(name: string): Promise<void> {
    await this.feature("updateProfileName").call(this.adapter, name);
  }

  async updateProfileStatus(text: string): Promise<void> {
    await this.feature("updateProfileStatus").call(this.adapter, text);
  }

  async profilePictureUrl(jid: string, type: "preview" | "image" = "preview"): Promise<string | undefined> {
    return this.feature("profilePictureUrl").call(this.adapter, jid, type);
  }

  async fetchStatus(...jids: string[]): Promise<unknown> {
    return this.feature("fetchStatus").call(this.adapter, ...jids);
  }

  /** Checks which numbers have an account. */
  async onWhatsApp(...numbers: string[]): Promise<unknown> {
    return this.feature("onWhatsApp").call(this.adapter, ...numbers);
  }

  async updateBlockStatus(jid: string, action: BlockAction): Promise<void> {
    await this.feature("updateBlockStatus").call(this.adapter, jid, action);
  }

  async fetchBlocklist(): Promise<string[]> {
    return this.feature("fetchBlocklist").call(this.adapter);
  }

  private feature<K extends keyof RichFeatures>(name: K): NonNullable<RichFeatures[K]> {
    const fn = this.adapter[name];
    if (typeof fn !== "function") {
      throw new Error(`"${name}" is not supported on ${this.platform}`);
    }
    return fn as NonNullable<RichFeatures[K]>;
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
