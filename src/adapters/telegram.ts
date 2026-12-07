import type { AdapterContext, IncomingMessage, PlatformAdapter, TelegramOptions } from "../types.js";

interface TgUser {
  id: number;
  first_name?: string;
  username?: string;
}

interface TgUpdate {
  update_id: number;
  message?: {
    message_id: number;
    date: number;
    text?: string;
    chat: { id: number };
    from?: TgUser;
  };
}

interface TgResponse<T> {
  ok: boolean;
  result: T;
  description?: string;
}

/**
 * Telegram Bot API adapter. Telegram has no linked-device pairing: the bot token
 * replaces the QR step, so `ready` fires as soon as getMe succeeds.
 * Uses long polling (getUpdates), so no public URL is needed.
 */
export class TelegramAdapter implements PlatformAdapter {
  readonly platform = "telegram" as const;
  private readonly base: string;
  private readonly doFetch: typeof fetch;
  private readonly pollTimeout: number;
  private ctx?: AdapterContext;
  private abort?: AbortController;
  private loop?: Promise<void>;
  private offset = 0;

  constructor(private readonly options: TelegramOptions) {
    this.base = `${options.apiBase ?? "https://api.telegram.org"}/bot${options.token}`;
    this.doFetch = options.fetch ?? fetch;
    this.pollTimeout = options.pollTimeout ?? 25;
  }

  async start(ctx: AdapterContext): Promise<void> {
    this.ctx = ctx;
    this.abort = new AbortController();
    const me = await this.call<TgUser>("getMe", {}, this.abort.signal);
    ctx.emit("ready", { id: String(me.id), name: me.first_name ?? me.username });
    this.loop = this.pollLoop(this.abort.signal);
  }

  async stop(): Promise<void> {
    const ctx = this.ctx;
    this.abort?.abort();
    await this.loop?.catch(() => undefined);
    this.abort = undefined;
    this.loop = undefined;
    this.ctx = undefined;
    ctx?.emit("disconnected", "stopped");
  }

  async sendText(chatId: string, text: string): Promise<void> {
    if (!this.ctx) throw new Error("Not connected");
    await this.call("sendMessage", { chat_id: chatId, text });
  }

  private async pollLoop(signal: AbortSignal): Promise<void> {
    let backoff = 1000;
    while (!signal.aborted) {
      try {
        const updates = await this.call<TgUpdate[]>(
          "getUpdates",
          { offset: this.offset, timeout: this.pollTimeout, allowed_updates: ["message"] },
          signal,
        );
        backoff = 1000;
        for (const u of updates) {
          this.offset = Math.max(this.offset, u.update_id + 1);
          this.dispatchUpdate(u);
        }
      } catch (err) {
        if (signal.aborted) return;
        this.ctx?.emit("error", err instanceof Error ? err : new Error(String(err)));
        await sleep(backoff, signal);
        backoff = Math.min(backoff * 2, 30_000);
      }
    }
  }

  private dispatchUpdate(u: TgUpdate): void {
    const m = u.message;
    if (!m || m.text === undefined) return;
    const message: IncomingMessage = {
      id: `${m.chat.id}:${m.message_id}`,
      chatId: String(m.chat.id),
      from: String(m.from?.id ?? m.chat.id),
      text: m.text,
      timestamp: m.date * 1000,
    };
    this.ctx?.emit("incoming", message);
  }

  private async call<T>(method: string, body: Record<string, unknown>, signal?: AbortSignal): Promise<T> {
    const res = await this.doFetch(`${this.base}/${method}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal,
    });
    const data = (await res.json()) as TgResponse<T>;
    if (!data.ok) throw new Error(`Telegram ${method} failed: ${data.description ?? res.status}`);
    return data.result;
  }
}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const t = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => {
      clearTimeout(t);
      resolve();
    }, { once: true });
  });
}
