import type {
  AdapterContext,
  GroupAction,
  IncomingMessage,
  MediaInput,
  MessageKey,
  PlatformAdapter,
  PollInput,
  WhatsAppOptions,
} from "../types.js";

/* eslint-disable @typescript-eslint/no-explicit-any */

/**
 * WhatsApp linked-device adapter, backed by the upstream @whiskeysockets/baileys (optional peer dependency).
 * Not verified against a live WhatsApp account yet. Using unofficial clients may get the account banned.
 *
 * Every Baileys feature stays available through `native`, the underlying socket (groups, media, polls,
 * reactions, presence, newsletters...). XivenFlow only normalises the common path (text in/out).
 */
export class WhatsAppAdapter implements PlatformAdapter {
  readonly platform = "whatsapp" as const;
  private sock?: any;
  private ctx?: AdapterContext;

  constructor(private readonly options: WhatsAppOptions) {}

  /** Full Baileys socket, for any feature not covered by the normalised API. Undefined until started. */
  get native(): any {
    return this.sock;
  }

  async start(ctx: AdapterContext): Promise<void> {
    this.ctx = ctx;
    let baileys: any;
    try {
      baileys = await import("@whiskeysockets/baileys");
    } catch {
      throw new Error("WhatsApp adapter needs the optional dependency @whiskeysockets/baileys");
    }
    const { default: makeWASocket, useMultiFileAuthState, DisconnectReason } = baileys;
    const { state, saveCreds } = await useMultiFileAuthState(this.options.authDir);

    const sock = makeWASocket({ auth: state, printQRInTerminal: false });
    this.sock = sock;
    sock.ev.on("creds.update", saveCreds);

    sock.ev.on("connection.update", async (update: any) => {
      const { connection, lastDisconnect, qr } = update;
      if (qr) {
        ctx.emit("qr", qr);
        ctx.emit("waiting_approval");
      }
      if (connection === "open") {
        const jid: string = sock.user?.id ?? "";
        ctx.emit("ready", { id: jid.split(":")[0].split("@")[0], name: sock.user?.name });
      }
      if (connection === "close") {
        const code = lastDisconnect?.error?.output?.statusCode;
        const loggedOut = code === DisconnectReason?.loggedOut;
        ctx.emit("disconnected", loggedOut ? "logged out" : "connection closed");
      }
    });

    if (this.options.phoneNumber && !state.creds?.registered) {
      const code = await sock.requestPairingCode(this.options.phoneNumber);
      ctx.emit("pairing_code", code);
    }

    sock.ev.on("messages.upsert", ({ messages, type }: any) => {
      if (type !== "notify") return;
      for (const m of messages) {
        if (m.key?.fromMe) continue;
        const text: string | undefined = m.message?.conversation ?? m.message?.extendedTextMessage?.text;
        const message: IncomingMessage = {
          id: m.key.id,
          chatId: m.key.remoteJid,
          from: m.key.participant ?? m.key.remoteJid,
          text,
          timestamp: Number(m.messageTimestamp) * 1000,
        };
        ctx.emit("incoming", message);
      }
    });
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

  async stop(): Promise<void> {
    this.sock?.end?.(undefined);
    this.sock = undefined;
    this.ctx = undefined;
  }

  async sendText(chatId: string, text: string): Promise<void> {
    await this.requireSock().sendMessage(chatId, { text });
  }

  private requireSock(): any {
    if (!this.sock) throw new Error("Not connected");
    return this.sock;
  }
}
