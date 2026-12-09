# Publier et tester Xiven Baileys

La première version publique de Xiven est `@xiven/baileys@1.0.0`. Ce numéro est celui de ton fork : les versions futures de Baileys upstream ne changeront pas automatiquement ton paquet ni son numéro. Le code de départ est basé sur Baileys 7.1.1, indiqué séparément dans `XIVEN_FORK.md`. Les trois composants internes du fork sont empaquetés avec des versions exactes, pour éviter qu’une nouvelle version de ces paquets soit sélectionnée automatiquement.

Le paquet n’existe pas encore sur npm : la première publication doit être faite manuellement depuis un compte autorisé à publier sous le scope `@xiven`. Les publications suivantes pourront passer par GitHub Actions.

## 1. Vérifier l’accès npm

Connecte-toi sur [npmjs.com](https://www.npmjs.com/) et vérifie que ton compte possède le scope `@xiven` ou a le droit d’y publier. Si ce n’est pas le cas, arrête-toi ici : il faudra choisir un scope que tu contrôles.

## 2. Construire le paquet initial

Dans un terminal, clone le dépôt et lance ces commandes. La compilation du core demande Rust, `wasm-pack` et `wasm-opt` de Binaryen.

```bash
git clone https://github.com/NoxCoreDev/Xivenbails.git
cd Xivenbails
corepack enable
pnpm install --frozen-lockfile
pnpm --filter @whiskeysockets/baileys-core build
pnpm build
pnpm test
pnpm lint
cd packages/baileys
pnpm pack
```

Le tarball créé s’appelle `xiven-baileys-1.0.0.tgz`. Les composants internes `@whiskeysockets/baileys-core`, `protococktail` et `libsignal` sont enregistrés dans le paquet à leurs versions exactes du dépôt.

## 3. Publier la première version

Connecte le terminal à npm, puis publie le tarball :

```bash
npm login
npm publish ./xiven-baileys-1.0.0.tgz --access public --tag latest
```

La tentative de publication doit être autorisée par la 2FA npm ou par un token granulaire autorisé pour publier. Si tu vois l’erreur 403 qui demande la 2FA, active la vérification en deux étapes dans les paramètres de ton compte npm, puis relance `npm publish` et saisis le code demandé. La documentation npm décrit les conditions pour publier un paquet scoped public : [publication des paquets scoped publics](https://docs.npmjs.com/creating-and-publishing-scoped-public-packages/).

Vérifie ensuite la version publiée :

```bash
npm view @xiven/baileys dist-tags versions
```

Tu dois voir `1.0.0` et le tag `latest`.

## 4. Activer GitHub Actions pour les prochaines versions

Sur la page npm du paquet, ouvre **Settings → Trusted Publisher**, puis ajoute **GitHub Actions** avec ces valeurs :

- Organization or user : `NoxCoreDev`
- Repository : `Xivenbails`
- Workflow filename : `publish-release.yml` (le nom du fichier seulement)
- Environment : vide
- Autoriser la publication directe avec `npm publish`

Le workflow du dépôt possède déjà la permission OIDC et publie avec `npm publish --provenance`. Pour les prochaines versions, augmente manuellement le numéro de version dans `packages/baileys/package.json`, puis pousse le tag Git correspondant. Après `1.0.0`, la prochaine petite correction peut être `1.0.1`, déclenchée par le tag `v1.0.1`. Ne pousse pas le tag `v1.0.0` après la publication manuelle. Consulte [Trusted Publishers](https://docs.npmjs.com/trusted-publishers/) et [les attestations de provenance](https://docs.npmjs.com/generating-provenance-statements/).

## 5. Tester le bot

Après la publication, depuis `examples/basic-bot` :

```bash
npm install @xiven/baileys@1.0.0
npm install
npm start
```

Scanne le QR avec WhatsApp → **Appareils connectés**, puis envoie `ping` au compte lié; il doit répondre `pong`. À la première connexion, Baileys suit les quatre newsletters demandées. Pour désactiver ce comportement sur le compte de test, ajoute `autoFollowNewsletters: []` aux options de `makeWASocket` dans `index.mjs`. Garde le dossier `auth/` privé.
