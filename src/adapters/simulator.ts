import { randomBytes } from "node:crypto";
import type { AdapterContext, IncomingMessage, PlatformAdapter, User } from "../types.js";

export interface SentMessage {
  chatId: string;
  text: string;
}

/**
 * Fake platform for tests and local development. It does no network I/O.
 * Call approve() and receive() from the test to drive the flow.
 */
export class SimulatorAdapter implements PlatformAdapter {
  readonly platform = "simulator" as const;
  private ctx?: AdapterContext;
  private readonly sent: SentMessage[] = [];
  private seq = 0;

  async start(ctx: AdapterContext): Promise<void> {
    this.ctx = ctx;
    ctx.emit("qr", `simulator:${randomBytes(8).toString("hex")}`);
    ctx.emit("waiting_approval");
  }

  async stop(): Promise<void> {
    this.ctx?.emit("disconnected", "stopped");
    this.ctx = undefined;
  }

  async sendText(chatId: string, text: string): Promise<void> {
    if (!this.ctx) throw new Error("Not connected");
    this.sent.push({ chatId, text });
  }

  /** Simulates the user scanning the QR code. */
  approve(user: User = { id: "sim-user", name: "Simulator" }): void {
    this.requireCtx().emit("ready", user);
  }

  /** Simulates an incoming message from the platform. */
  receive(chatId: string, from: string, text: string): void {
    const message: IncomingMessage = {
      id: `sim-${++this.seq}`,
      chatId,
      from,
      text,
      timestamp: Date.now(),
    };
    this.requireCtx().emit("incoming", message);
  }

  /** Messages the client sent through this adapter. */
  get outbox(): readonly SentMessage[] {
    return this.sent;
  }

  private requireCtx(): AdapterContext {
    if (!this.ctx) throw new Error("Simulator not started");
    return this.ctx;
  }
}
