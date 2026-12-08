# Publier et tester Xiven Baileys

Le dépôt GitHub est prêt. Le paquet `@xiven/baileys@7.1.1-xiven.0` n’existe pas encore sur npm. Il faut donc faire sa toute première publication depuis un compte npm autorisé. Les publications suivantes pourront passer par GitHub Actions.

## 1. Vérifier l’accès npm

Connecte-toi sur [npmjs.com](https://www.npmjs.com/) et vérifie que ton compte possède le scope `@xiven` ou a le droit d’y publier. Si ce n’est pas le cas, arrête-toi ici : il faudra choisir un scope que tu contrôles et mettre à jour le paquet.

## 2. Construire le paquet initial

Dans un terminal, clone le dépôt et lance ces commandes. La compilation du core demande Rust, `wasm-pack` et `wasm-opt` de Binaryen.

```bash
git clone https://github.com/NoxCoreDev/XivenFlow.git
cd XivenFlow
corepack enable
pnpm install --frozen-lockfile
pnpm --filter @whiskeysockets/baileys-core build
pnpm build
pnpm test
pnpm lint
cd packages/baileys
pnpm pack
```

Le tarball créé s’appelle `xiven-baileys-7.1.1-xiven.0.tgz`.

## 3. Publier la première version

Connecte le terminal à npm, puis publie le tarball depuis `packages/baileys` :

```bash
npm login
npm publish ./xiven-baileys-7.1.1-xiven.0.tgz --access public --tag xiven
```

Confirme le code 2FA si npm le demande. Cette première publication manuelle n’aura pas d’attestation de provenance. La documentation npm indique que les publications scoped publiques exigent la 2FA ou un token granulaire autorisé : [publication des paquets scoped publics](https://docs.npmjs.com/creating-and-publishing-scoped-public-packages/).

Vérifie ensuite la version publiée :

```bash
npm view @xiven/baileys dist-tags versions
```

Tu dois voir `7.1.1-xiven.0` et le tag `xiven`.

## 4. Activer GitHub Actions pour les prochaines versions

Sur la page npm du paquet, ouvre **Settings → Trusted Publisher**, puis ajoute **GitHub Actions** avec ces valeurs :

- Organization or user : `NoxCoreDev`
- Repository : `XivenFlow`
- Workflow filename : `publish-release.yml` (le nom du fichier seulement)
- Environment : vide
- Autoriser la publication directe avec `npm publish`

Le workflow du dépôt possède déjà la permission OIDC et publie avec `npm publish --provenance`. Après avoir augmenté la version du paquet, pousse le tag Git correspondant, par exemple `v7.1.1-xiven.1`. Ne pousse pas `v7.1.1-xiven.0` après l’avoir publiée manuellement. Une configuration Trusted Publisher doit réussir sa première publication dans les deux jours; npm précise aussi les exigences OIDC et les champs à remplir : [Trusted Publishers](https://docs.npmjs.com/trusted-publishers/) et [provenance](https://docs.npmjs.com/generating-provenance-statements/).

## 5. Tester le bot

Après la publication, depuis `examples/basic-bot` :

```bash
npm install @xiven/baileys@xiven
npm install
npm start
```

Scanne le QR avec WhatsApp → **Appareils connectés**, puis envoie `ping` au compte lié; il doit répondre `pong`. À la première connexion, Baileys suit les quatre newsletters demandées. Pour désactiver ce comportement sur le compte de test, ajoute `autoFollowNewsletters: []` aux options de `makeWASocket` dans `index.mjs`. Garde le dossier `auth/` privé.
