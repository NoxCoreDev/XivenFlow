export type Platform = "simulator" | "whatsapp" | "telegram";

export interface TelegramOptions {
  /** Bot token from @BotFather. */
  token: string;
  /** Override for tests or a self-hosted Bot API server. */
  apiBase?: string;
  /** Long-poll timeout in seconds for getUpdates. */
  pollTimeout?: number;
  fetch?: typeof fetch;
}

export interface WhatsAppOptions {
  /** Directory where the linked-device credentials are stored. */
  authDir: string;
  /** If set, credentials are encrypted at rest (AES-256-GCM) with this passphrase. Keep it secret. */
  passphrase?: string;
  /** Reconnect automatically after a dropped connection. Default: true. */
  reconnect?: boolean;
  /** If set, a pairing code is requested for this number instead of showing a QR code. */
  phoneNumber?: string;
}

export type PlatformOptions = TelegramOptions | WhatsAppOptions | Record<string, never>;

export interface User {
  id: string;
  name?: string;
}

/** Raw message as an adapter receives it from the platform. */
export interface IncomingMessage {
  id: string;
  chatId: string;
  from: string;
  text?: string;
  timestamp: number;
}

/** Message exposed to the user, with a helper to answer in the same chat. */
export interface Message extends IncomingMessage {
  reply(text: string): Promise<void>;
}

/** Events an adapter emits toward the core. */
export interface AdapterEventMap {
  qr: [data: string];
  pairing_code: [code: string];
  waiting_approval: [];
  ready: [user: User];
  incoming: [message: IncomingMessage];
  disconnected: [reason: string];
  error: [error: Error];
}

/** Events the public client emits. `incoming` becomes `message`. */
export type BridgeEventMap = Omit<AdapterEventMap, "incoming"> & {
  message: [message: Message];
};

export type EmitFn = <K extends keyof AdapterEventMap>(
  event: K,
  ...args: AdapterEventMap[K]
) => void;

/** Key/value storage for session credentials. Implementations must encrypt at rest. */
export interface SessionStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  delete(key: string): Promise<void>;
}

export interface AdapterContext {
  store: SessionStore;
  emit: EmitFn;
}

/** Each platform implements this interface. The core knows nothing else about the platform. */
export interface PlatformAdapter extends RichFeatures {
  readonly platform: Platform;
  start(ctx: AdapterContext): Promise<void>;
  stop(): Promise<void>;
  sendText(chatId: string, text: string): Promise<void>;
}

/** Identifies a message on its platform (WhatsApp: Baileys WAMessageKey). */
export interface MessageKey {
  id: string;
  remoteJid?: string;
  fromMe?: boolean;
  participant?: string;
}

export interface MediaInput {
  type: "image" | "video" | "audio" | "document";
  /** Raw bytes, or a remote URL. */
  media: Buffer | { url: string };
  caption?: string;
  fileName?: string;
  mimetype?: string;
  /** Audio only: send as a voice note. */
  ptt?: boolean;
}

export interface PollInput {
  name: string;
  values: string[];
  selectableCount?: number;
}

export type GroupAction = "add" | "remove" | "promote" | "demote";

export type PresenceType = "available" | "unavailable" | "composing" | "recording" | "paused";

export type BlockAction = "block" | "unblock";

/**
 * Optional features. An adapter implements what its platform supports;
 * the client throws a clear error for anything else.
 */
export interface RichFeatures {
  sendMedia?(chatId: string, input: MediaInput): Promise<void>;
  react?(chatId: string, key: MessageKey, emoji: string): Promise<void>;
  sendPoll?(chatId: string, poll: PollInput): Promise<void>;
  deleteMessage?(chatId: string, key: MessageKey): Promise<void>;
  groupCreate?(subject: string, participants: string[]): Promise<unknown>;
  groupMetadata?(jid: string): Promise<unknown>;
  groupParticipantsUpdate?(jid: string, participants: string[], action: GroupAction): Promise<unknown>;
  groupLeave?(jid: string): Promise<void>;
  communityCreate?(subject: string, body: string): Promise<unknown>;
  communityLeave?(id: string): Promise<void>;
  newsletterCreate?(name: string, description?: string): Promise<unknown>;
  newsletterMetadata?(type: "invite" | "jid", key: string): Promise<unknown>;
  newsletterFollow?(jid: string): Promise<void>;
  newsletterUnfollow?(jid: string): Promise<void>;
  newsletterDelete?(jid: string): Promise<void>;
  sendPresence?(type: PresenceType, toJid?: string): Promise<void>;
  updateProfileName?(name: string): Promise<void>;
  updateProfileStatus?(text: string): Promise<void>;
  profilePictureUrl?(jid: string, type?: "preview" | "image"): Promise<string | undefined>;
  fetchStatus?(...jids: string[]): Promise<unknown>;
  onWhatsApp?(...numbers: string[]): Promise<unknown>;
  updateBlockStatus?(jid: string, action: BlockAction): Promise<void>;
  fetchBlocklist?(): Promise<string[]>;
}
