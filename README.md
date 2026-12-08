# @xiven/flow

Bibliothèque TypeScript / Node.js (20+) pour agir comme **appareil lié** sur des plateformes de messagerie. Une seule API pour toutes les plateformes, un adaptateur par plateforme.

- **Telegram** : connexion par token de bot (Bot API, long polling).
- **WhatsApp** : appareil lié (QR code ou code d'appairage), basé sur le Baileys officiel.
- **Fonctions avancées** : médias, réactions, sondages, suppression, groupes (WhatsApp).
- **Accès complet** : tout ce que Baileys sait faire reste disponible via `client.native`.

> ⚠️ WhatsApp : l'adaptateur n'a pas encore été validé sur un compte réel. Un client non officiel peut faire bannir le compte. Voir [Avertissements](#avertissements).

## Sommaire

- [Installation](#installation)
- [Démarrage rapide](#démarrage-rapide)
- [Plateformes](#plateformes)
- [API](#api)
- [Accès natif à Baileys](#accès-natif-à-baileys)
- [Architecture](#architecture)
- [Feuille de route](#feuille-de-route)
- [Avertissements](#avertissements)
- [Crédits et licence](#crédits-et-licence)

## Installation

```bash
npm install @xiven/flow
```

Pour WhatsApp, installer aussi le Baileys officiel :

```bash
npm install @whiskeysockets/baileys@^7.1.1
```

Il est optionnel : sans lui, l'adaptateur WhatsApp échoue avec un message explicite, et Telegram fonctionne seul.

## Démarrage rapide

### Telegram

```ts
import { BridgeClient } from "@xiven/flow";

const client = new BridgeClient({
  platform: "telegram",
  options: { token: process.env.BOT_TOKEN! }, // token de @BotFather
});

client.on("ready", (user) => console.log("Bot connecté :", user));
client.on("message", async (m) => {
  if (m.text === "ping") await m.reply("pong");
});

await client.connect();
```

### WhatsApp

```ts
import { BridgeClient } from "@xiven/flow";

const client = new BridgeClient({
  platform: "whatsapp",
  options: { authDir: "./auth" }, // dossier des identifiants de session
});

client.on("qr", (qr) => console.log("Scanner ce QR :", qr));
client.on("pairing_code", (code) => console.log("Code d'appairage :", code));
client.on("ready", (user) => console.log("Connecté :", user));
client.on("message", async (m) => {
  if (m.text === "ping") await m.reply("pong");
});

await client.connect();
```

Options WhatsApp :

| Option | Défaut | Rôle |
|---|---|---|
| `authDir` | — | Dossier des identifiants (obligatoire) |
| `passphrase` | — | Si défini, les identifiants sont chiffrés au repos (AES-256-GCM, clé dérivée par scrypt) |
| `phoneNumber` | — | Appairage par code au lieu du QR |
| `reconnect` | `true` | Reconnexion automatique avec backoff (1 s → 30 s) |

Avec `passphrase`, le même mot de passe est nécessaire à chaque démarrage. Sans lui, la session est perdue.

Pour l'appairage par code au lieu du QR, passer le numéro :

```ts
options: { authDir: "./auth", phoneNumber: "33612345678" }
```

Le code s'affiche alors via l'événement `pairing_code`.

## Plateformes

| Plateforme | Connexion | Options | État |
|---|---|---|---|
| `telegram` | Token de bot | `{ token, apiBase?, pollTimeout?, fetch? }` | Implémentée, testée avec une API simulée |
| `whatsapp` | Appareil lié (QR ou code) | `{ authDir, phoneNumber? }` | Écrite sur le Baileys officiel, **non validée sur un compte réel** |
| `simulator` | Factice, pour les tests | — | Implémentée |

Telegram n'a pas d'appairage : `ready` arrive dès que le token est accepté, sans QR.

## API

### `new BridgeClient(options)`

| Option | Type | Description |
|---|---|---|
| `platform` | `"telegram" \| "whatsapp" \| "simulator"` | Plateforme à utiliser |
| `options` | voir [Plateformes](#plateformes) | Options propres à la plateforme |
| `store` | `SessionStore` | Stockage des identifiants (défaut : `MemoryStore`, rien n'est persisté) |
| `adapter` | `PlatformAdapter` | Adaptateur personnalisé à la place de l'adaptateur intégré |

### Méthodes

| Méthode | Retour | Description |
|---|---|---|
| `connect()` | `Promise<void>` | Démarre la connexion. Erreur si déjà connecté. |
| `disconnect()` | `Promise<void>` | Ferme la connexion. Émet `disconnected`. |
| `sendText(chatId, text)` | `Promise<void>` | Envoie un message texte. Erreur si non connecté. |
| `on(event, fn)` / `off(event, fn)` | `this` | Ajoute ou retire un écouteur. |
| `native` | `unknown` | Handle natif de la plateforme (socket Baileys pour WhatsApp). |

### Événements

| Événement | Payload | Quand |
|---|---|---|
| `qr` | `string` | QR code à afficher (WhatsApp) |
| `pairing_code` | `string` | Code à saisir sur le téléphone (WhatsApp, avec `phoneNumber`) |
| `waiting_approval` | — | En attente de validation sur le téléphone (WhatsApp) |
| `ready` | `User` (`{ id, name? }`) | Connecté et prêt |
| `message` | `Message` | Message entrant |
| `disconnected` | `string` | Connexion fermée, avec la raison |
| `error` | `Error` | Erreur d'un adaptateur ou d'un écouteur |

### Message

```ts
interface Message {
  id: string;        // identifiant du message sur la plateforme
  chatId: string;    // conversation où répondre
  from: string;      // expéditeur
  text?: string;     // texte, s'il y en a un
  timestamp: number; // en millisecondes
  reply(text: string): Promise<void>; // répond dans le même chat
}
```

Un écouteur qui lève une erreur n'arrête pas les autres : l'erreur part dans l'événement `error`.

## Fonctions avancées (WhatsApp)

Ces méthodes passent par la socket Baileys. Sur une plateforme qui ne les supporte pas (ex. Telegram), elles lèvent `"<nom>" is not supported on <plateforme>`.

| Méthode | Description |
|---|---|
| `sendMedia(chatId, { type, media, caption?, fileName?, mimetype?, ptt? })` | Envoie image, vidéo, audio ou document. `media` : `Buffer` ou `{ url }`. |
| `react(chatId, key, emoji)` | Réagit à un message. `""` retire la réaction. |
| `sendPoll(chatId, { name, values, selectableCount? })` | Envoie un sondage. |
| `deleteMessage(chatId, key)` | Supprime un message. |
| `groupCreate(subject, participants)` | Crée un groupe. |
| `groupMetadata(jid)` | Lit les infos d'un groupe. |
| `groupParticipantsUpdate(jid, participants, action)` | `action` : `"add"`, `"remove"`, `"promote"`, `"demote"`. |
| `groupLeave(jid)` | Quitte un groupe. |
| `communityCreate(subject, body)` / `communityLeave(id)` | Crée ou quitte une communauté. |
| `newsletterCreate(name, description?)` / `newsletterMetadata(type, key)` | Crée une chaîne, lit ses infos. |
| `newsletterFollow(jid)` / `newsletterUnfollow(jid)` / `newsletterDelete(jid)` | Suit, ne suit plus, supprime une chaîne. |
| `sendPresence(type, toJid?)` | `available`, `unavailable`, `composing`, `recording`, `paused`. |
| `updateProfileName(name)` / `updateProfileStatus(text)` | Modifie le nom ou le statut du compte. |
| `profilePictureUrl(jid, type?)` | URL de la photo de profil. |
| `fetchStatus(...jids)` | Lit les statuts (textes "à propos") de contacts. |
| `onWhatsApp(...numbers)` | Vérifie quels numéros ont un compte WhatsApp. |
| `updateBlockStatus(jid, "block" \| "unblock")` / `fetchBlocklist()` | Bloque, débloque, liste les bloqués. |

`key` est un `MessageKey` : `{ id, remoteJid?, fromMe?, participant? }`.

Pour tout le reste (appels, statuts à publier, historique, fonctions business…), utiliser `client.native`.

## Accès natif à Baileys

Pour WhatsApp, `client.native` (ou `adapter.native`) donne la socket Baileys complète, une fois `connect()` appelé. Toutes les fonctions de Baileys sont donc disponibles : groupes, médias, sondages, réactions, présence, newsletters, etc.

```ts
client.on("ready", async () => {
  const sock = client.native as import("@whiskeysockets/baileys").WASocket;
  await sock.sendMessage("33612345678@s.whatsapp.net", {
    image: { url: "./photo.jpg" },
    caption: "Bonjour",
  });
});
```

Ce qui est accessible via `native` suit l'API de Baileys, pas celle de XivenFlow : sa documentation fait foi pour ces appels.

## Architecture

```
src/
  types.ts             contrat commun : PlatformAdapter, événements, Message
  client.ts            BridgeClient : écouteurs, reply(), erreurs isolées
  store.ts             SessionStore ; MemoryStore pour les tests uniquement
  encrypted-store.ts   SessionStore chiffré (AES-256-GCM, scrypt)
  adapters/
    telegram.ts        Bot API
    whatsapp.ts        Baileys officiel : pairing, reconnexion, API commune
    whatsapp-auth.ts   état d'authentification Baileys adossé à un SessionStore
    simulator.ts       plateforme factice, sans réseau
```

Pour ajouter une plateforme : implémenter `PlatformAdapter` (`start`, `stop`, `sendText`) et émettre les événements via `ctx.emit`.

## Tests

```bash
npm install
npm test
```

Les tests n'ont pas besoin de réseau : le simulateur et une API Telegram simulée suffisent.

## Feuille de route

- [x] Contrat commun et cœur du client
- [x] Adaptateur Telegram
- [x] Simulateur et tests
- [~] Adaptateur WhatsApp : écrit, à valider sur un compte réel
- [x] Stockage chiffré des identifiants (`passphrase`) : tests unitaires du stockage
- [x] Reconnexion automatique côté WhatsApp : non testée contre un vrai serveur
- [ ] Appels, publication de statuts, historique de messages, fonctions business : via `client.native`
- [ ] Autres plateformes

## Avertissements

- **WhatsApp** : les clients non officiels violent les conditions d'utilisation de WhatsApp, et un compte peut être restreint ou banni. Pour un usage en production, préférer l'API officielle WhatsApp Business Cloud API.
- **Telegram** : le token du bot donne le contrôle du bot. Ne pas le committer ; le passer par des variables d'environnement.
- **Identifiants** : la session WhatsApp donne accès au compte. Utiliser `passphrase` et protéger le dossier `authDir`. Sans `passphrase`, les identifiants sont en clair.
- **Forks** : ne pas utiliser de forks tiers de Baileys, comme `@mdsockets/baileys` / MD-Baileys, dont l'historique contient du code malveillant non divulgué.

## Crédits et licence

- WhatsApp s'appuie sur [Baileys](https://github.com/WhiskeySockets/Baileys) (`@whiskeysockets/baileys`), créé par WhiskeySockets.
- Licence : [MIT](./LICENSE).
