import type { Platform, PlatformAdapter, PlatformOptions, TelegramOptions, WhatsAppOptions } from "../types.js";
import { SimulatorAdapter } from "./simulator.js";
import { TelegramAdapter } from "./telegram.js";
import { WhatsAppAdapter } from "./whatsapp.js";

/** Creates the adapter for a platform, validating its options. */
export function createAdapter(platform: Platform, options?: PlatformOptions): PlatformAdapter {
  switch (platform) {
    case "simulator":
      return new SimulatorAdapter();
    case "telegram": {
      const opts = options as Partial<TelegramOptions> | undefined;
      if (!opts?.token) throw new Error('Telegram requires options.token (bot token from @BotFather)');
      return new TelegramAdapter(opts as TelegramOptions);
    }
    case "whatsapp": {
      const opts = options as Partial<WhatsAppOptions> | undefined;
      if (!opts?.authDir) throw new Error("WhatsApp requires options.authDir (credentials directory)");
      return new WhatsAppAdapter(opts as WhatsAppOptions);
    }
    default:
      throw new Error(`Unknown platform "${String(platform)}"`);
  }
}
