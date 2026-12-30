# Liseuse — Plan
Cahier des charges : v1.0 (5 décembre 2026) — Plan du 5 décembre 2026

Ordre : sonde d'abord (risque principal), puis squelette, parcours de lecture de bout en bout, données, fonctions secondaires, cas limites, finitions.

### T1 — Sonde voix et écran éteint
But : prouver que Piper (FR + ES) sonne bien, calcule assez vite sur le téléphone et lit 30 min écran verrouillé sans coupure.
Fichiers : sonde/index.html, sonde/tts-worker.js (généré depuis src/tts-worker-src.js)
Critères couverts : 8.5, 8.14 (voix agréable), questions ouvertes 1 à 3
Test : tests/t01-sonde.py (chargement voix, enchaînement des phrases, aucune erreur) + test manuel de Chris sur le téléphone (30 min écran éteint, choix des 2 voix)
Dépend de : —
- [x] fait (sonde APK : 0 coupure écran éteint sur le téléphone)

### T2 — Squelette
But : l'appli s'ouvre, version affichée, manifest, service worker minimal.
Fichiers : index.html, app.js, manifest.json, sw.js
Test : tests/t02-squelette.spec.js — la page s'ouvre sans erreur, version visible, SW enregistré
Dépend de : T1 concluant
- [ ] fait

### T3 — Extraction EPUB
But : module pur qui sort titre, chapitres et phrases d'un EPUB.
Fichiers : lib/epub.js
Critères couverts : 8.1, 8.9
Test : tests/t03-epub.test.js (node --test, EPUB de test FR et ES)
Dépend de : T2
- [x] fait (code + tests automatiques ; à valider sur le téléphone)

### T4 — Extraction PDF
But : texte dans l'ordre, sans en-têtes, pieds de page ni numéros répétés ; détection d'un PDF sans texte.
Fichiers : lib/pdf.js
Critères couverts : 8.3, 8.4
Test : tests/t04-pdf.test.js (PDF de test avec en-têtes répétés, 2 colonnes, PDF image)
Dépend de : T2
- [x] fait (code + tests automatiques ; à valider sur le téléphone)

### T5 — Détection de la langue
But : français ou espagnol à partir d'un échantillon de texte.
Fichiers : lib/langue.js
Critères couverts : 8.1, 8.2
Test : tests/t05-langue.test.js
Dépend de : T2
- [x] fait (code + tests automatiques ; à valider sur le téléphone)

### T6 — Moteur de lecture
But : reprendre la file d'attente de la sonde (réserve d'avance, Media Session, commandes dans la notification), phrase précédente/suivante.
Fichiers : lib/lecteur.js, app.js
Critères couverts : 8.1, 8.5, 8.6
Test : tests/t06-lecteur.spec.js
Dépend de : T1, T3
- [x] fait (code + tests automatiques ; à valider sur le téléphone)

### T7 — Bibliothèque et ajout de fichiers
But : bouton « + », copie en IndexedDB, liste avec avancement, suppression.
Fichiers : lib/biblio.js, app.js
Critères couverts : 8.13
Test : tests/t07-biblio.spec.js
Dépend de : T3, T4
- [x] fait (code + tests automatiques ; à valider sur le téléphone)

### T8 — Reprise
But : position (document, chapitre, phrase) sauvegardée ; écran d'accueil « Reprendre ».
Critères couverts : 8.7
Test : tests/t08-reprise.spec.js
Dépend de : T6, T7
- [x] fait (code + tests automatiques ; à valider sur le téléphone)

### T9 — Vitesse
Critères couverts : 8.8
Test : tests/t09-vitesse.spec.js
Dépend de : T6
- [x] fait (code + tests automatiques ; à valider sur le téléphone)

### T10 — Table des matières
Critères couverts : 8.9
Test : tests/t10-tdm.spec.js
Dépend de : T6
- [x] fait (code + tests automatiques ; à valider sur le téléphone)

### T11 — Partager vers Liseuse
But : réception des PDF/EPUB depuis Gmail ou Drive (share target).
Critères couverts : 8.10
Test : tests/t11-partage.spec.js + test sur le téléphone
Dépend de : T7
- [x] fait (code + tests automatiques ; à valider sur le téléphone)

### T12 — Cas limites et hors ligne
But : premier lancement sans voix (taille annoncée), bibliothèque vide, PDF scanné, mode avion (moteur et voix en cache local).
Critères couverts : 8.4, 8.11, 8.12, 8.13
Test : tests/t12-limites.spec.js
Dépend de : T7
- [ ] fait

### T13 — Style et icônes
But : 3 directions visuelles (skill design-appli), style retenu appliqué, icônes (icones-appli).
Dépend de : T12
- [ ] fait

### T14 — APK (seulement si nécessaire)
But : Capacitor distant si la lecture écran éteint ou le partage ne marchent pas depuis Chrome.
Dépend de : résultat de T1 et T11
- [ ] fait

## Écarts
- [2026-12-05] Kokoro n'est pas comparé : sa version navigateur (kokoro-js) ne propose que des voix anglaises. Comparaison faite entre voix Piper FR et ES.
- [2026-12-05] Les nouvelles PWA ne s'installent pas sur le téléphone : la sonde s'utilise directement dans un onglet Chrome (ou raccourci d'écran d'accueil). L'APK n'est prévue qu'en T14 si besoin.
- [2026-12-05] Sonde v0.1 sur le téléphone : calcul à 0,9× (un seul cœur), coupures de 8 à 11 s surtout écran éteint. Sonde v0.2 : calcul multi-cœurs (service worker d'isolation) + mode « voix du système » pour tester SherpaTTS (Piper natif).
- [2026-12-05] Sondes navigateur écartées : Piper web trop lent (0,7× même multi-cœurs) et la voix du système s'arrête dès que Chrome (ou Brave) passe en arrière-plan. Siwis via SherpaTTS validée à l'écoute.
- [2026-12-05] Nouvelle architecture : APK Capacitor (appli web embarquée dans `app/`) + module natif `ReaderService` (service au premier plan « lecture média ») qui confie les phrases au moteur du téléphone (SherpaTTS). Sonde APK v0.1 avant le reste. T14 devient obligatoire et passe juste après T1.
- [2026-12-05] Test T5 corrigé : le corps de texte était identique sur toutes les pages (irréaliste) et passait pour un pied de page.
- [2026-12-05] Tâches T3 à T11 regroupées dans une même livraison (v0.2.0). Tests : tests/t03-texte, t04-epub, t05-pdf (node --test) et tests/t06-appli.py (parcours complet avec un faux lecteur natif).
- [2026-12-05] Position de lecture enregistrée par le service natif (SharedPreferences) à chaque phrase : elle reste juste même si la page web est endormie écran éteint.
- [2026-12-05] Sondes web retirées du dépôt (dossiers sonde/, vendor/, src/) : piste abandonnée.

### T15 — Mode Lire (texte écrit)
But : choisir entre Écouter (voix) et Lire (texte en pages, façon liseuse), à la même phrase.
Fichiers : app/lecture.js, app/app.js, app/index.html, app/style.css, lib/decoupe.js, lib/document.js, lib/biblio.js, vendor/literata/
Test : tests/t07-lire.py (bascule, pages, toucher/balayer, chapitres, réglages, reprise, passage à la voix, surlignage de la phrase dite, ancien document)
- [x] fait (v0.4.0 ; à valider sur le téléphone)

## Écarts (suite)
- [2026-12-20] v0.4.0 : les paragraphes sont désormais enregistrés à l'import. Les documents ajoutés avant gardent un découpage approché en mode Lire (les supprimer puis les réimporter pour retrouver les vrais paragraphes).
- [2026-12-20] Position partagée Écouter/Lire : champ `posSource` ('ecoute' | 'lecture') dans la fiche du document ; la position du lecteur natif ne l'emporte que si le dernier déplacement vient de la voix.

### T16 — Mise à jour en direct et sauvegarde
But : plus jamais de réinstallation pour une modification de l'interface ; bibliothèque exportable.
Fichiers : app/maj.js, app/sauvegarde.js, app/version.json, .github/workflows/web.yml, capacitor.config.json (LiveUpdate), plugins Filesystem et Share
Test : tests/t08-maj.py (rien touché → appliquée, touché → bandeau, 1 recherche/heure, APK trop ancien → « Installer », export puis restauration)
- [x] fait (v0.5.0, APK build 11 = « natif » minimal ; à installer une fois sur le téléphone)

### T18 — Livre complet : début du texte, couvertures, images, mises en valeur, temps restant, contraste
Fichiers : app/lib/depart.js, app/lib/duree.js, app/images.js, app/lib/epub.js, app/lib/document.js, app/lib/biblio.js (format 2)
Test : tests/t10-depart.test.mjs, tests/t04-epub.test.mjs, tests/t11-livre.py
- [x] fait (v0.7.0 ; à valider sur le téléphone)
- Un document ajouté avant la v0.7.0 se complète en ajoutant de nouveau le même fichier : la place est conservée.
- Illustrations sauvegardées jusqu'à 20 Mo au total ; au-delà, le livre se complète en ajoutant de nouveau le fichier.
- v0.7.1 : un livre est reconnu par son titre, son auteur et son texte (fichier renommé ou modifié) ; les doublons sont réunis au démarrage.
- v0.7.2 : la comparaison ignore apostrophes, accents et espaces, et accepte une autre édition du même livre (ou « Nom, Prénom »).
- v0.7.3 : la carte « En cours » montre le dernier livre ouvert, même à 0 % ; un livre resté avant le début du texte se rouvre au vrai début (tests/t13-reprise.py).
