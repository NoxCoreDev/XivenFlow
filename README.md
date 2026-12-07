# @xiven/flow

Bibliothèque TypeScript (Node.js 20+) pour agir comme **appareil lié** à un compte de messagerie : affichage d'un QR code ou d'un code d'appairage, puis envoi et réception de messages. Une seule API pour toutes les plateformes, un adaptateur par plateforme.

```ts
import { BridgeClient } from "@xiven/flow";

const client = new BridgeClient({ platform: "telegram", options: { token: process.env.BOT_TOKEN! } });
client.on("qr", (qr) => console.log("Scanner ce QR :", qr));
client.on("pairing_code", (code) => console.log("Code d'appairage :", code));
client.on("ready", (user) => console.log("Connecté :", user));
client.on("message", async (m) => {
  if (m.text === "ping") await m.reply("pong");
});
await client.connect();
```

## Plateformes

| Plateforme | Connexion | Options | État |
|---|---|---|---|
| `telegram` | Token de bot (Bot API, long polling) | `{ token }` | Implémentée, testée avec une API simulée |
| `whatsapp` | Appareil lié (QR ou code d'appairage) | `{ authDir, phoneNumber? }` | Basée sur le Baileys officiel (`@whiskeysockets/baileys`, peer dependency), **non testée sur un vrai compte** |
| `simulator` | Factice, pour les tests | — | Implémentée |

Telegram n'a pas d'appairage : le token remplace le QR, donc `ready` arrive dès que `getMe` répond. Pour WhatsApp, installer `@whiskeysockets/baileys` à côté du paquet. Toutes les fonctions de Baileys restent accessibles via `adapter.native` (groupes, médias, sondages, réactions, présence, newsletters…). Le paquet ne réimplémente pas le protocole.

> Ne pas utiliser de forks tiers (ex. `@mdsockets/baileys` / `MD-Baileys`) : leur historique contient du code malveillant non divulgué.

## Événements

| Événement | Charge utile | Rôle |
|---|---|---|
| `qr` | `string` | Données à afficher en QR code |
| `pairing_code` | `string` | Code à saisir sur le téléphone |
| `waiting_approval` | — | En attente de validation sur le téléphone |
| `ready` | `User` | Appareil lié et prêt |
| `message` | `Message` | Message entrant ; `reply(text)` répond dans le même chat |
| `disconnected` | `string` | Connexion fermée |
| `error` | `Error` | Erreur d'un adaptateur ou d'un écouteur |

## Architecture

- `src/types.ts` : contrat commun. Chaque plateforme implémente `PlatformAdapter` (`start`, `stop`, `sendText`) et émet des événements normalisés.
- `src/client.ts` : cœur de la bibliothèque. Il gère les écouteurs, transforme `incoming` en `message` avec `reply()`, et isole les erreurs des écouteurs.
- `src/store.ts` : stockage des identifiants de session. `MemoryStore` ne sert qu'aux tests.
- `src/adapters/simulator.ts` : plateforme factice sans réseau, utilisée par les tests.

## État d'avancement

- [x] Contrat commun et cœur du client
- [x] Simulateur et tests
- [ ] Stockage chiffré au repos (non implémenté : `MemoryStore` ne persiste rien)
- [x] Adaptateur Telegram (Bot API)
- [~] Adaptateur WhatsApp : code écrit, à valider sur un compte réel
- [ ] Reconnexion automatique côté WhatsApp
- [ ] Autres plateformes (ex. messagerie NOXGRAM, plus tard)

## Risques et limites

- **Conditions d'utilisation** : WhatsApp et la plupart des messageries interdisent les clients non officiels. Un compte peut être restreint ou banni. Pour un usage en production, préférer les API officielles (WhatsApp Business Cloud API, Telegram Bot API).
- **Cryptographie** : les primitives viendront de bibliothèques éprouvées (libsignal, libsodium). Aucune cryptographie maison.
- **Identifiants** : une session liée donne accès au compte. Le stockage doit être chiffré et protégé, sinon le compte est exposé.

## Développement

```bash
npm install
npm test   # tests sans réseau
```
