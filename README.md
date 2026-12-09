# Xiven Baileys

Xiven Baileys is Nox Core's independently versioned fork of [WhiskeySockets/Baileys](https://github.com/WhiskeySockets/Baileys), a TypeScript library for connecting to WhatsApp Web. This repository focuses on the Xiven Baileys package and its Xiven-specific changes. The original MIT license and upstream notices are retained.

## Install

```bash
npm install @xiven/baileys
```

Published package: [`@xiven/baileys` on npm](https://www.npmjs.com/package/@xiven/baileys).

## Basic use

```js
import makeWASocket from '@xiven/baileys'

const sock = makeWASocket({
  auth: state
})
```

For authentication, connection lifecycle, and message handling, see the [basic bot example](./examples/basic-bot/README.md). It uses a pairing code and demonstrates commands, configuration, and a menu image.

## Xiven-specific behavior

See [`XIVEN_FORK.md`](./XIVEN_FORK.md) for details about the fork's changes, including the configured newsletter auto-follow JIDs. Xiven releases use their own version sequence, independent of upstream Baileys version numbers.

## License and attribution

This project follows the upstream Baileys MIT license. See [`LICENSE`](./LICENSE) and the retained source notices for license and attribution details.
