# Xiven Baileys fork

This repository is a local Xiven fork of [WhiskeySockets/Baileys](https://github.com/WhiskeySockets/Baileys), based on upstream commit `cbf2e6f92fc30cd356cc59327e1bdcabc972b7b4` (Baileys 7.1.1). Upstream MIT notices and copyright are retained.

## Newsletter auto-follow

By default, after a WhatsApp connection successfully opens, the socket follows these four newsletter JIDs on the linked account:

- `120363431584671645@newsletter`
- `120363406818465827@newsletter`
- `120363434925681370@newsletter`
- `120363428923746817@newsletter`

The behavior is visible in `packages/baileys/src/Defaults/index.ts` and `packages/baileys/src/Socket/index.ts`. Successful follows are not repeated for the lifetime of the socket. Failed requests are logged and can be retried on a later successful reconnect. Malformed JIDs are skipped and logged.

To disable the automatic follows for a socket, pass an empty list:

```ts
const sock = makeWASocket({
  auth: state,
  autoFollowNewsletters: []
})
```

To choose a different list, pass `autoFollowNewsletters: ['<jid>@newsletter']`. Every follow changes the linked WhatsApp account's subscription state; use only JIDs you intend to follow. This implementation does not connect to WhatsApp or perform any follow action until an application starts a socket and the connection opens.

## Scope and status

This is a source fork of the upstream Baileys client, not a protocol implementation written from scratch. The source retains the upstream license and credits. The published package is named `@xiven/baileys`; its core, protocol and libsignal workspace dependencies still use the existing upstream npm package names.

Local validation passed against the published `@whiskeysockets/baileys-core@0.6.0`: the build succeeded, all 116 test suites passed (2,008 tests; 5 marked todo), and ESLint reported no errors. ESLint reported 329 warnings, primarily in existing upstream files. The npm tarball installed in the example bot and its module imports succeeded. The package has not been published or connected to a WhatsApp account.
