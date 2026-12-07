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
  /** Directory where the linked-device credentials are stored (NOT encrypted yet). */
  authDir: string;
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
export interface PlatformAdapter {
  readonly platform: Platform;
  start(ctx: AdapterContext): Promise<void>;
  stop(): Promise<void>;
  sendText(chatId: string, text: string): Promise<void>;
}
