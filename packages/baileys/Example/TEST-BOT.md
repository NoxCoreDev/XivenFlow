# Bot de test Xivenbails

Ce bot sert à tester manuellement les APIs exposées par `@xiven/baileys` avant distribution. Il ne lance aucune action tout seul : il répond uniquement aux commandes reçues dans WhatsApp.

## Prérequis

- Node.js 20 ou supérieur ;
- dépendances du monorepo installées avec `pnpm install` (le core WASM est téléchargé automatiquement) ;
- un compte WhatsApp de test dédié est recommandé.

Depuis la racine du dépôt :

```bash
pnpm --filter @xiven/baileys test-bot
```

Le QR apparaît dans les logs de connexion. Pour utiliser un code de pairing, fournissez le numéro international sans `+` :

```bash
PAIRING_PHONE=33600000000 pnpm --filter @xiven/baileys test-bot
```

Selon la configuration de la version utilisée, le QR reste le mode de connexion par défaut. Les identifiants sont stockés dans `.test-bot-auth` (ou dans `TEST_BOT_AUTH_DIR`). Ce dossier est local, ignoré par Git et peut être supprimé pour relier le bot à un autre compte :

```bash
rm -rf .test-bot-auth
```

Pour tester `!status`, configurez une liste de destinataires séparée par des virgules :

```bash
STATUS_RECIPIENTS=33600000000@s.whatsapp.net,33611111111@s.whatsapp.net \
  pnpm --filter @xiven/baileys test-bot
```

## Commandes

Envoyez les commandes depuis un autre compte ou un autre chat :

| Commande | Fonction |
| --- | --- |
| `!help` | Affiche l'aide. |
| `!ping` | Vérifie la réception et la réponse du bot. |
| `!rich` | Envoie un message rich et déclenche son édition inline. |
| `!html <html>` | Envoie un message HTML. Utilisez uniquement du HTML de test. |
| `!edit <texte>` | Édite le dernier message créé par `!rich` dans ce chat. |
| `!status <texte>` | Teste `sendStatus`, avec `STATUS_RECIPIENTS`. |
| `!group-status <jid@g.us> <texte>` | Teste `sendGroupStatus` sur le groupe indiqué. |
| `!newsletter <jid@newsletter> <texte>` | Teste l'envoi d'un statut newsletter. |
| `!newsletter-list <jid@newsletter>` | Teste la lecture des dix derniers statuts newsletter. |

Les commandes de groupe et de newsletter valident le format du JID avant l'appel. Les opérations de révocation, de réaction et toute suppression ne sont volontairement pas exposées dans ce bot pour éviter les actions destructives pendant les essais.

## Vérification sans connexion

Le dispatch dépend de l'événement WhatsApp `messages.upsert`. Pour un test de compilation sans ouvrir de session, utilisez :

```bash
pnpm --filter @xiven/baileys build
```

Le bot utilise directement les sources TypeScript du dépôt (`../src`), comme l'exemple existant. Le core WASM est préparé automatiquement par le hook `postinstall` depuis l'artefact publié vérifié par checksum ; aucune installation Rust/wasm-pack manuelle n'est nécessaire pour lancer le bot. Le build de la librairie reste la source de génération JavaScript publiée dans `packages/baileys/lib/`.
