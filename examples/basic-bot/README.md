# Xiven Baileys basic bot

A small WhatsApp bot example powered by `@xiven/baileys`. It pairs with a phone number and supports commands with or without the configured prefix.

## Install and run

For a new server:

```bash
git clone https://github.com/NoxCoreDev/Xivenbails.git
cd Xivenbails/examples/basic-bot
npm install
npm install @xiven/baileys@1.0.0
npm start
```

On each unregistered start, the bot asks for the WhatsApp number once. Enter the country code and number; `+` signs, spaces, and punctuation are stripped automatically. The pairing code appears after you press Enter. In WhatsApp, open **Linked devices → Link a device → Link with phone number**, then enter the fresh code immediately. Keep it private.

The session is saved in `auth/`. Later starts reuse it. To connect a different WhatsApp account, stop the bot, back up anything you need, then remove `auth/` and start again.

## Configure the bot

Edit `config.mjs` to set `botName`, `ownerName`, `ownerNumber`, `prefix`, `pairingCode`, and `menuImage`. The default custom pairing code is `XIVENNOX`, displayed as `XIVE-NNOX`. A custom code must contain exactly eight letters or digits. Leave `pairingCode` empty to let Baileys generate a code. The code is requested only while registering a fresh, unregistered session; an existing saved session will not request a new pairing code.

## Commands

- `ping` — replies `Pong!`
- `alive` — shows the bot status and owner
- `uptime` — shows how long the process has been running
- `owner` — shows owner details
- `time` — shows the current time
- `date` — shows the current date
- `repo` — links to the Xiven Baileys repository
- `help` or `menu` — sends the command menu with the configured image

Commands work with or without the prefix. For example, `ping` and `.ping` both work when the prefix is `.`.

You can test from another WhatsApp account. Messages sent by the linked account to other chats are ignored. Commands in the linked account's own “Message yourself” chat are accepted, when WhatsApp reports that chat as the account's own JID.

Baileys internal logs are silenced to avoid dumping large history-sync payloads. The bot still prints its startup banner and concise app-level connection and command errors. Do not post raw WhatsApp history-sync logs publicly; share only the short error line and status code if you need help.

## Update an existing server checkout

Do not clone into the existing directory again. These commands update the checkout while preserving `config.mjs`:

```bash
cd ~/Xivenbails
git fetch https://github.com/NoxCoreDev/Xivenbails.git main
git status --short
git pull --ff-only https://github.com/NoxCoreDev/Xivenbails.git main
cd examples/basic-bot
npm install
npm start
```

If your checkout is elsewhere, replace `~/Xivenbails` with its actual path. If `git pull` says the branches have diverged, stop and make a backup of `config.mjs`; do not run `git reset --hard` unless you intentionally want to discard local changes.

## Recover from `device_removed` / 401

`device_removed` means WhatsApp revoked that linked-device session. Stop the bot, back up its settings, remove only the saved authentication directory, then start it and pair again. If pairing expires with a `408`, the bot clears an incomplete, unregistered pairing state at the next start and asks for a fresh number and code.

```bash
cd ~/Xivenbails/examples/basic-bot
cp config.mjs config.mjs.backup
rm -rf auth
npm start
```

The pairing code is private. Never share it or the contents of `auth/`.
