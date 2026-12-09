# Bot de test Xiven Baileys

Ce bot se connecte à WhatsApp avec un code de jumelage et répond aux commandes `ping`, `alive`, `uptime`, `owner` et `menu`, avec ou sans préfixe.

## Démarrer le bot

```bash
git clone https://github.com/NoxCoreDev/Xivenbails.git
cd Xivenbails/examples/basic-bot
npm install @xiven/baileys@1.0.0
npm install
npm start
```

Au premier lancement, le bot demande seulement le numéro WhatsApp en format international, chiffres seulement, indicatif du pays inclus (par exemple `33612345678`). Dès que tu appuies sur Entrée, il affiche un code de jumelage. Dans WhatsApp, ouvre **Appareils connectés → Associer un appareil → Associer avec un numéro de téléphone**, puis saisis ce code. Garde-le privé. Au démarrage suivant, la session enregistrée dans `auth/` évite de refaire l’association. Pour associer un autre compte, arrête le bot et supprime `auth/`.

Pour choisir un code de jumelage personnalisé, modifie `pairingCode` dans `config.mjs`. Mets huit caractères sans tiret, par exemple `XIVENNOX`; le bot l’affichera sous la forme `XIVE-NNOX`. Laisse la valeur vide pour obtenir un nouveau code généré par Baileys à chaque association.

Dans `config.mjs`, tu peux régler `botName`, `ownerName`, `ownerNumber` et `prefix`. Les commandes fonctionnent sans préfixe (`ping`) ou avec le préfixe (`.ping` par défaut). Pour tester, envoie le message depuis **un autre compte WhatsApp** vers le compte associé. Le bot ignore volontairement les messages envoyés par le compte lui-même (`fromMe`); un message envoyé dans la discussion « À vous-même » ne déclenchera donc pas de réponse.

Les commandes disponibles sont `ping` → `pong`, `alive`, `uptime`, `owner` et `menu`. Si le bot reçoit un message mais ne répond pas, lis les lignes `Message reçu` et `Réponse envoyée` dans le terminal. Les lignes `got history notification` sont la synchronisation de l’historique WhatsApp, pas des commandes entrantes.

Par défaut, Xiven Baileys suit les quatre newsletters configurées dans `XIVEN_FORK.md` lorsque la connexion s’ouvre. Pour désactiver ce comportement dans le bot de test, ajoute `autoFollowNewsletters: []` aux options de `makeWASocket` dans `index.mjs`.
