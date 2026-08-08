# Stock de vin — Editeur webhook Discord

Petite app pour gerer un stock d'environ 10 vins et mettre a jour un message
Discord (embed) a chaque changement, via un webhook.

## 1. Creer le webhook Discord

1. Va sur le salon Discord ou tu veux afficher le stock
2. Clique sur la roue crantee du salon (Modifier le salon) > **Integrations** > **Webhooks**
3. Clique sur **Nouveau webhook**, donne-lui un nom (ex: "Stock Vin")
4. Clique sur **Copier l'URL du webhook** — garde-la de cote, tu en auras besoin

## 2. Installer le projet sur ton serveur Pterodactyl

1. Cree un nouveau serveur Node.js sur Pterodactyl (comme pour ton app FRPD),
   ou un nouveau dossier si tu preferes le lancer a cote sur le meme serveur
2. Upload tous les fichiers de ce projet (server.js, package.json, dossier public/, etc.)
3. Dans le terminal Pterodactyl, lance :
   ```
   npm install
   ```
4. Copie `.env.example` en `.env` :
   ```
   cp .env.example .env
   ```
5. Ouvre `.env` et remplis :
   - `APP_PASSWORD` : le mot de passe que toi et tes personnes de confiance utiliserez
   - `SESSION_SECRET` : n'importe quelle longue chaine aleatoire (ex: tape n'importe quoi au clavier)
   - `DISCORD_WEBHOOK_URL` : colle l'URL copiee a l'etape 1
   - `DISCORD_MESSAGE_ID` : laisse VIDE pour l'instant, on le remplit a l'etape 4
   - `PORT` : le port assigne par Pterodactyl (regarde dans les parametres de ton serveur)

## 3. Demarrer le serveur

```
npm start
```

Va ensuite sur l'URL/IP de ton serveur (celle que Pterodactyl t'indique) dans ton navigateur.

## 4. Creer le premier message Discord

1. Connecte-toi avec ton mot de passe (`APP_PASSWORD`)
2. Ajoute tes vins (nom + quantite) dans la liste
3. Clique sur **Sauvegarder localement**
4. Ouvre la section **"Premiere utilisation ?"** en bas de page
5. Clique sur **Creer le message Discord**
6. Un ID de message va s'afficher — copie-le
7. Retourne dans ton fichier `.env`, colle-le dans `DISCORD_MESSAGE_ID`
8. Redemarre le serveur (`npm start` a nouveau, ou via le panel Pterodactyl : Restart)

## 5. Utilisation au quotidien

1. Connecte-toi sur la page
2. Modifie les quantites (ou ajoute/supprime un vin)
3. Clique sur **Mettre a jour Discord** → le message Discord se met a jour direct

## Notes

- Le mot de passe est le meme pour tout le monde (toi + tes personnes de
  confiance). Si tu veux des comptes separes plus tard, on pourra faire
  evoluer ca.
- Les donnees du stock sont stockees dans un fichier `stock.json` cree
  automatiquement a cote de `server.js`.
- Si un jour tu casses le message Discord (suppression accidentelle), refais
  simplement l'etape 4 pour en creer un nouveau.
