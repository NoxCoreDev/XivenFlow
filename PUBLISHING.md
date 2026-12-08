# Publication et test de Xiven Baileys

Le fork est nommé `@xiven/baileys` et sa version initiale est `7.1.1-xiven.0`. La publication est configurée pour utiliser le tag npm `xiven`, afin de ne pas remplacer le tag `latest` de l’upstream.

## Avant publication

1. Vérifier que le scope npm `@xiven` est contrôlé par ton compte et que le nom `@xiven/baileys` est disponible.
2. Dans les paramètres npm du paquet, configurer un **Trusted Publisher** GitHub Actions pour le dépôt choisi par NoxCoreDev et le workflow `.github/workflows/publish-release.yml`.
3. Sur la branche `main`, exécuter les vérifications depuis la racine du dépôt :

```bash
corepack enable
pnpm install --frozen-lockfile
pnpm --filter @whiskeysockets/baileys-core build
pnpm build
pnpm test
pnpm lint
```

La compilation locale du core requiert le toolchain Rust du dépôt, `wasm-pack` et `wasm-opt` (Binaryen). Le workflow GitHub compile le core automatiquement lorsqu’aucun artefact précompilé n’est épinglé. Le lint réussit avec des avertissements hérités; vérifie qu’il ne signale aucune erreur.

## Publier la première version

Le workflow GitHub Actions publie le paquet lorsqu’un tag `v*` est poussé. Après fusion des changements sur `main` :

```bash
git checkout main
git pull --ff-only
git tag v7.1.1-xiven.0
git push origin v7.1.1-xiven.0
```

Le workflow vérifie que le tag correspond à `packages/baileys/package.json`, construit le paquet, vérifie ses dépendances workspace et publie uniquement `@xiven/baileys` avec le tag npm `xiven`. Il ne publie pas sous les noms upstream `baileys` ou `@whiskeysockets/baileys`.

## Tester le bot minimal

Depuis `examples/basic-bot`, après la publication :

```bash
npm install @xiven/baileys@xiven
npm install
npm start
```

Scanne le QR affiché depuis WhatsApp > **Appareils connectés**, puis envoie `ping` au compte lié; le bot répond `pong`. Le dossier local `auth/` contient les identifiants de session et ne doit jamais être partagé.

Par défaut, une connexion ouverte suit les quatre newsletters listées dans `XIVEN_FORK.md`. Pour éviter cet effet sur un compte de test, ajoute `autoFollowNewsletters: []` aux options de `makeWASocket` dans `examples/basic-bot/index.mjs`.
