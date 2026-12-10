# Xiven Baileys

**Your WhatsApp Web client. Your version. Your updates.**

Xiven Baileys is an independently versioned WhatsApp Web client fork maintained by **Noxcoredev (Nox Core)**. It is based on the TypeScript source of [WhiskeySockets/Baileys](https://github.com/WhiskeySockets/Baileys), with Xiven-specific changes and its own release line, starting at **1.0.0**.

- **npm:** [`@xiven/baileys`](https://www.npmjs.com/package/@xiven/baileys)
- **Source code:** [github.com/NoxCoreDev/Xivenbails](https://github.com/NoxCoreDev/Xivenbails)
- **Developer:** Noxcoredev
- **Contact:** [t.me/Noxcoredev](https://t.me/Noxcoredev)

## What Xiven Baileys does

Use Xiven Baileys to connect a Node.js application to WhatsApp Web. The client supports the Baileys socket and authentication workflow for pairing and reconnecting, sending and receiving messages, and working with WhatsApp chats, groups, and media supported by the library.

Xiven's current fork-specific feature automatically follows four configured WhatsApp newsletter JIDs after a connection opens:

- `120363431584671645@newsletter`
- `120363406818465827@newsletter`
- `120363434925681370@newsletter`
- `120363428923746817@newsletter`

The list can be disabled or replaced per socket with `autoFollowNewsletters`. See [Xiven fork details](./XIVEN_FORK.md).

## Install

Requires Node.js 20 or later.

```bash
npm install @xiven/baileys
```

The package is published as `@xiven/baileys` and uses Xiven's independent version numbers. Check npm for the current published release.

## Quick start

```js
import makeWASocket, { useMultiFileAuthState } from '@xiven/baileys'

const { state, saveCreds } = await useMultiFileAuthState('./auth')
const sock = makeWASocket({ auth: state })
sock.ev.on('creds.update', saveCreds)
sock.ev.on('connection.update', ({ connection }) => {
  if (connection === 'open') console.log('Xiven Baileys is connected')
})
sock.ev.on('messages.upsert', ({ messages }) => {
  for (const message of messages) {
    console.log('Received message:', message.key.remoteJid)
  }
})
```

Use the socket events above to add pairing, message handling, and other Baileys features to your own application. Xiven Baileys is a library, not a bundled bot; for a full production bot example, see [MININOXBOT](https://github.com/NoxCoreDev/MININOXBOT), which uses `@xiven/baileys` directly.

## Project ownership and upstream credit

Xiven Baileys is maintained by **Noxcoredev**. This is an independently versioned fork: Xiven controls its own source changes and release numbers. It remains based on Baileys and retains the upstream MIT license and copyright notices. See [`LICENSE`](./LICENSE) for license terms.

- GitHub: [@Noxcoredev](https://github.com/Noxcoredev)
- Telegram: [t.me/Noxcoredev](https://t.me/Noxcoredev)
- Upstream project: [WhiskeySockets/Baileys](https://github.com/WhiskeySockets/Baileys)
