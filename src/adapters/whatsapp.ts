import { EncryptedFileStore } from "../encrypted-store.js";
import type {
  AdapterContext,
  BlockAction,
  GroupAction,
  IncomingMessage,
  MediaInput,
  MessageKey,
  PlatformAdapter,
  PollInput,
  PresenceType,
  WhatsAppOptions,
} from "../types.js";
import { makeStoreAuthState } from "./whatsapp-auth.js";

/* eslint-disable @typescript-eslint/no-explicit-any */

const RECONNECT_MIN_MS = 1_000;
const RECONNECT_MAX_MS = 30_000;

async function loadBaileys(): Promise<any> {
  try {
    return await import("@whiskeysockets/baileys");
  } catch {
    throw new Error("WhatsApp adapter needs the dependency @whiskeysockets/baileys (npm install @whiskeysockets/baileys)");
  }
}

/**
 * WhatsApp linked-device adapter, built on the upstream @whiskeysockets/baileys (peer dependency).
 * Handles pairing (QR or code), reconnection with backoff, optional encrypted credentials,
 * and the common API. Everything else is reachable through `native`.
 *
 * Not yet validated against a live WhatsApp account. Unofficial clients can get accounts banned.
 */
export class WhatsAppAdapter implements PlatformAdapter {
  readonly platform = "whatsapp" as const;
  private sock?: any;
  private ctx?: AdapterContext;
  private baileys?: any;
  private authStore?: EncryptedFileStore;
  private stopped = true;
  private reconnectTimer?: ReturnType<typeof setTimeout>;
  private backoffMs = RECONNECT_MIN_MS;
  private pairingRequested = false;

  constructor(private readonly options: WhatsAppOptions) {}

  /** Full Baileys socket, for anything not covered by the common API. Undefined while disconnected. */
  get native(): any {
    return this.sock;
  }

  async start(ctx: AdapterContext): Promise<void> {
    this.ctx = ctx;
    this.stopped = false;
    this.baileys = await loadBaileys();
    if (this.options.passphrase) {
      this.authStore = await EncryptedFileStore.open(this.options.authDir, this.options.passphrase);
    }
    await this.open();
  }

  async stop(): Promise<void> {
    this.stopped = true;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = undefined;
    const sock = this.sock;
    this.sock = undefined;
    sock?.end?.(undefined);
    this.ctx?.emit("disconnected", "stopped");
    this.ctx = undefined;
  }

  private async open(): Promise<void> {
    const { state, saveCreds } = await this.loadAuth();
    const makeWASocket = this.baileys.default ?? this.baileys.makeWASocket;
    const sock = makeWASocket({ auth: state, printQRInTerminal: false });
    this.sock = sock;
    sock.ev.on("creds.update", saveCreds);
    sock.ev.on("connection.update", (update: any) => this.onConnectionUpdate(sock, update));
    sock.ev.on("messages.upsert", (event: any) => this.onMessages(event));

    const phone = this.options.phoneNumber;
    if (phone && !state.creds?.registered && !this.pairingRequested) {
      this.pairingRequested = true;
      const code = await sock.requestPairingCode(phone);
      this.ctx?.emit("pairing_code", code);
    }
  }

  private async loadAuth(): Promise<{ state: any; saveCreds: () => Promise<void> }> {
    if (this.authStore) return makeStoreAuthState(this.authStore, this.baileys);
    const { useMultiFileAuthState } = this.baileys;
    return useMultiFileAuthState(this.options.authDir);
  }

  private onConnectionUpdate(sock: any, update: any): void {
    if (sock !== this.sock || !this.ctx) return; // stale socket from before a reconnect
    const { connection, lastDisconnect, qr } = update;
    const ctx = this.ctx;

    if (qr) {
      ctx.emit("qr", qr);
      ctx.emit("waiting_approval");
    }

    if (connection === "open") {
      this.backoffMs = RECONNECT_MIN_MS;
      const jid: string = sock.user?.id ?? "";
      ctx.emit("ready", { id: jid.split(":")[0].split("@")[0], name: sock.user?.name });
    }

    if (connection === "close") {
      const code = lastDisconnect?.error?.output?.statusCode;
      const loggedOut = code === this.baileys.DisconnectReason?.loggedOut;
      this.sock = undefined;

      if (this.stopped) return;
      if (loggedOut || this.options.reconnect === false) {
        this.stopped = true;
        ctx.emit("disconnected", loggedOut ? "logged out" : "connection closed");
        return;
      }

      ctx.emit("disconnected", `connection closed (code ${code ?? "unknown"}), reconnecting`);
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect(): void {
    const delay = this.backoffMs;
    this.backoffMs = Math.min(this.backoffMs * 2, RECONNECT_MAX_MS);
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = undefined;
      if (this.stopped) return;
      this.open().catch((err) => {
        this.ctx?.emit("error", err instanceof Error ? err : new Error(String(err)));
        if (!this.stopped) this.scheduleReconnect();
      });
    }, delay);
  }

  private onMessages(event: any): void {
    if (event.type !== "notify" || !this.ctx) return;
    for (const m of event.messages) {
      if (m.key?.fromMe) continue;
      const text: string | undefined = m.message?.conversation ?? m.message?.extendedTextMessage?.text;
      const message: IncomingMessage = {
        id: m.key.id,
        chatId: m.key.remoteJid,
        from: m.key.participant ?? m.key.remoteJid,
        text,
        timestamp: Number(m.messageTimestamp) * 1000,
      };
      this.ctx.emit("incoming", message);
    }
  }

  async sendText(chatId: string, text: string): Promise<void> {
    await this.requireSock().sendMessage(chatId, { text });
  }

  async sendMedia(chatId: string, input: MediaInput): Promise<void> {
    await this.requireSock().sendMessage(chatId, {
      [input.type]: input.media,
      caption: input.caption,
      fileName: input.fileName,
      mimetype: input.mimetype,
      ...(input.type === "audio" ? { ptt: input.ptt ?? false } : {}),
    });
  }

  async react(chatId: string, key: MessageKey, emoji: string): Promise<void> {
    await this.requireSock().sendMessage(chatId, { react: { text: emoji, key: { remoteJid: chatId, ...key } } });
  }

  async sendPoll(chatId: string, poll: PollInput): Promise<void> {
    await this.requireSock().sendMessage(chatId, {
      poll: { name: poll.name, values: poll.values, selectableCount: poll.selectableCount ?? 1 },
    });
  }

  async deleteMessage(chatId: string, key: MessageKey): Promise<void> {
    await this.requireSock().sendMessage(chatId, { delete: { remoteJid: chatId, ...key } });
  }

  async groupCreate(subject: string, participants: string[]): Promise<unknown> {
    return this.requireSock().groupCreate(subject, participants);
  }

  async groupMetadata(jid: string): Promise<unknown> {
    return this.requireSock().groupMetadata(jid);
  }

  async groupParticipantsUpdate(jid: string, participants: string[], action: GroupAction): Promise<unknown> {
    return this.requireSock().groupParticipantsUpdate(jid, participants, action);
  }

  async groupLeave(jid: string): Promise<void> {
    await this.requireSock().groupLeave(jid);
  }

  async communityCreate(subject: string, body: string): Promise<unknown> {
    return this.requireSock().communityCreate(subject, body);
  }

  async communityLeave(id: string): Promise<void> {
    await this.requireSock().communityLeave(id);
  }

  async newsletterCreate(name: string, description?: string): Promise<unknown> {
    return this.requireSock().newsletterCreate(name, description);
  }

  async newsletterMetadata(type: "invite" | "jid", key: string): Promise<unknown> {
    return this.requireSock().newsletterMetadata(type, key);
  }

  async newsletterFollow(jid: string): Promise<void> {
    await this.requireSock().newsletterFollow(jid);
  }

  async newsletterUnfollow(jid: string): Promise<void> {
    await this.requireSock().newsletterUnfollow(jid);
  }

  async newsletterDelete(jid: string): Promise<void> {
    await this.requireSock().newsletterDelete(jid);
  }

  async sendPresence(type: PresenceType, toJid?: string): Promise<void> {
    await this.requireSock().sendPresenceUpdate(type, toJid);
  }

  async updateProfileName(name: string): Promise<void> {
    await this.requireSock().updateProfileName(name);
  }

  async updateProfileStatus(text: string): Promise<void> {
    await this.requireSock().updateProfileStatus(text);
  }

  async profilePictureUrl(jid: string, type: "preview" | "image" = "preview"): Promise<string | undefined> {
    return this.requireSock().profilePictureUrl(jid, type);
  }

  async fetchStatus(...jids: string[]): Promise<unknown> {
    return this.requireSock().fetchStatus(...jids);
  }

  async onWhatsApp(...numbers: string[]): Promise<unknown> {
    return this.requireSock().onWhatsApp(...numbers);
  }

  async updateBlockStatus(jid: string, action: BlockAction): Promise<void> {
    await this.requireSock().updateBlockStatus(jid, action);
  }

  async fetchBlocklist(): Promise<string[]> {
    return this.requireSock().fetchBlocklist();
  }

  private requireSock(): any {
    if (!this.sock) throw new Error("Not connected");
    return this.sock;
  }
}
