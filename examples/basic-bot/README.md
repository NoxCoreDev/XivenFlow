# Bot minimal Xiven Baileys

Ce bot se connecte à WhatsApp avec un code de jumelage et répond `pong` au message `ping`.

## Tester avec le paquet npm publié

```bash
git clone https://github.com/NoxCoreDev/Xivenbails.git
cd Xivenbails/examples/basic-bot
npm install @xiven/baileys@1.0.0
npm install
npm start
```

Au premier lancement, le terminal demande le numéro WhatsApp avec son indicatif pays, puis un code personnalisé facultatif de huit caractères. Entre le numéro en chiffres, sans `+` ni espaces. Pour utiliser le code `XIVE-NNOX`, saisis-le avec le tiret : l’exemple retire le tiret avant de l’envoyer à WhatsApp. Appuie sur Entrée à la question du code pour laisser Baileys en générer un.

Dans WhatsApp, ouvre **Appareils connectés → Associer un appareil → Associer avec un numéro de téléphone**, puis saisis le code affiché dans le terminal. Garde ce code privé. Le dossier `auth/` contient les identifiants de session; ne le partage pas.

Après la connexion, envoie `ping` au compte lié : le bot répond `pong`. Au démarrage suivant, le dossier `auth/` permet de réutiliser la session. Pour lier un autre compte, arrête le bot et supprime d’abord ce dossier.

Par défaut, Xiven Baileys suit automatiquement les quatre newsletters configurées dans `XIVEN_FORK.md` quand la connexion s’ouvre. Pour désactiver cette action dans le test, ajoute `autoFollowNewsletters: []` aux options de `makeWASocket` dans `index.mjs`.
