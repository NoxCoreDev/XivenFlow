# Basic Xiven Baileys bot

This minimal bot prints the WhatsApp pairing QR code in the terminal and replies `pong` to incoming `ping` messages.

## Use the local fork tarball

From the repository root, build and pack the library:

```bash
corepack enable
pnpm install --frozen-lockfile
pnpm --filter @whiskeysockets/baileys-core build
pnpm build
cd packages/baileys
pnpm pack
cd ../../examples/basic-bot
npm install ../../packages/baileys/xiven-baileys-1.0.0.tgz
npm install
npm start
```

The core build requires the repository's Rust toolchain, `wasm-pack`, and `wasm-opt` from Binaryen.

## Use the published npm version

After `@xiven/baileys@1.0.0` has been published:

```bash
npm install @xiven/baileys@1.0.0
npm install
npm start
```

Scan the displayed QR code from WhatsApp's **Linked devices** screen. Then send `ping` to the linked account. Keep the `auth/` directory private because it contains the linked-device session.

By default, this fork follows the four Xiven newsletter JIDs configured in `XIVEN_FORK.md` after the connection opens. To disable that behavior, set `autoFollowNewsletters: []` in the `makeWASocket` options in `index.mjs`.

This example only handles text messages. It does not send messages automatically to contacts or groups.
