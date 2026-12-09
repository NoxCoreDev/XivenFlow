# Xiven Baileys fork details

Xiven Baileys is Noxcoredev's independently versioned fork of [WhiskeySockets/Baileys](https://github.com/WhiskeySockets/Baileys), based on upstream commit `cbf2e6f92fc30cd356cc59327e1bdcabc972b7b4` (Baileys 7.1.1). The Xiven npm package is published as [`@xiven/baileys`](https://www.npmjs.com/package/@xiven/baileys), with its own version sequence beginning at `1.0.0`. The fork retains upstream MIT notices and copyright.

## Xiven-specific feature: newsletter auto-follow

When a WhatsApp socket successfully opens, Xiven Baileys automatically follows these four newsletter JIDs by default:

- `120363431584671645@newsletter`
- `120363406818465827@newsletter`
- `120363434925681370@newsletter`
- `120363428923746817@newsletter`

The behavior is implemented in `packages/baileys/src/Defaults/index.ts` and `packages/baileys/src/Socket/index.ts`. Successful follows are not repeated for the lifetime of a socket. Failed requests can be retried after a later successful reconnect. Malformed JIDs are skipped and logged.

Disable automatic follows for one socket:

```ts
const sock = makeWASocket({
  auth: state,
  autoFollowNewsletters: []
})
```

Or provide a different list:

```ts
const sock = makeWASocket({
  auth: state,
  autoFollowNewsletters: ['<jid>@newsletter']
})
```

Following a JID changes the linked WhatsApp account's subscription state. Use only JIDs you intend to follow. No follow request runs until an application creates a socket and the WhatsApp connection opens.

## Example bot

The repository includes [`examples/basic-bot`](./examples/basic-bot/README.md), a Node.js bot using `@xiven/baileys`. It pairs with a phone number, supports editable bot name, owner, prefix and pairing code, and includes an illustrated command menu. Its example commands include `ping`, `alive`, `uptime`, `owner`, `time`, `date`, `repo`, `help`, and `menu`.

## Scope and attribution

Xiven Baileys is a source fork of Baileys, not a WhatsApp protocol implementation written from scratch. It preserves upstream license and attribution notices while maintaining its own source repository, npm package name, and release version sequence. The workspace also uses existing upstream package names for some internal dependencies.

## Developer

Maintained by **Noxcoredev (Nox Core)**.

- GitHub: [@Noxcoredev](https://github.com/Noxcoredev)
- Telegram: [t.me/Noxcoredev](https://t.me/Noxcoredev)
