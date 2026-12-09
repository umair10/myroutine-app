# MyRoutine

Application web installable (PWA) pour suivre ses routines sportives, ses repas (quantité, note diététique, gourmandises) et son poids. Fonctionne sur Android, iPhone et PC, hors connexion, synchronisée par Firebase (offre gratuite Spark).

## Développement

```bash
npm install
npm run dev      # serveur local
npm test         # tests de la logique (TZ=Europe/Paris conseillé)
npm run build    # version de production dans dist/
```

Sans configuration Firebase (`src/config.js` à `null`), l'app tourne en **mode local** : données dans le navigateur uniquement.

## Mise en place (une seule fois)

1. **Projet Firebase** (compte Google perso) : connexion Google activée, base Firestore créée, règles de `firestore.rules` publiées (remplacer OWNER_EMAIL par l'adresse Gmail autorisée), application Web déclarée. Recopier `firebaseConfig` dans `src/config.js`.
2. **Notifications** : Cloud Messaging > Certificats Web Push > générer une paire de clés, recopier la clé publique dans `vapidKey` (`src/config.js`).
3. **Hébergement** : contenu de `dist/` publié (GitHub Pages ou Firebase Hosting). Ajouter le domaine dans Authentication > Paramètres > Domaines autorisés.
4. **Script des notifications** : nouveau projet sur script.google.com (même compte), coller `apps-script/Code.gs` et `apps-script/appsscript.json` (afficher le manifeste dans les paramètres du projet), renseigner `PROJECT_ID`, exécuter `installer`.
5. **Sur chaque appareil** : ouvrir l'adresse de l'app, l'installer (iPhone : Safari > Partager > Sur l'écran d'accueil), se connecter, puis Poids > Notifications > « Activer les notifications ici ».

## Données (Firestore)

```
users/{uid}                     { email, lastSeen }
users/{uid}/meta/profile        { name, heightCm, birthDate, targetKg, treatsMaxWeek }
users/{uid}/meta/settings       { notifications, timezone }
users/{uid}/routines/{id}       { name, slots: [{ day: 1-7, start, end }], startDate, endDate|null }
users/{uid}/days/{AAAA-MM-JJ}   { meals: { breakfast|lunch|dinner: { qty, score, sugar, fried, comment } }, sessions: { 'routineId@jour': true } }
users/{uid}/weights/{AAAA-MM-JJ}{ kg }
users/{uid}/tokens/{jeton}      { createdAt, ua, timezone }
```
