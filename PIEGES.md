# PIEGES — Liseuse

## À retenir
(10 lignes max, les plus importantes en haut)
- [2026-12-20] Le texte du téléphone de Chris est agrandi (~130 %) : v0.6.0, cadran et boutons d'écoute hors de l'écran — Faire plutôt : écrans en hauteur fixe (flex, texte qui se resserre), tailles en clamp(), et lancer tests/t09-ecrans.py (texte 130 %, 360×640) avant de livrer.
- [2026-12-20] Depuis la v0.5.0, l'appli web se met à jour en direct (LiveUpdate, pré-version web-v<version>) — Faire plutôt : à chaque version, changer ensemble VERSION (app/app.js), app/version.json et package.json ; ne relever « natif » (build APK minimal) que si la partie Android change.
- [2026-12-20] Tests Playwright : `time.sleep` bloque les réponses simulées par `page.route` (fetch en attente) — Faire plutôt : `pg.wait_for_timeout(ms)`.
- [2026-12-20] Un plugin Capacitor répond « oui » à `if (Plugin.methode)` même si la méthode n'existe pas en natif — Faire plutôt : ne jamais tester l'existence d'une méthode sur un plugin natif ; tester le faux lecteur (window.LISEUSE_FAUX_LECTEUR) ou appeler dans un try/catch.
- [2026-12-05] Aucune page web ne lit écran éteint sur le téléphone (Chrome, Brave) — Faire plutôt : toute lecture passe par ReaderService (natif) avec SherpaTTS.
- [2026-12-05] Piper dans le navigateur trop lent sur le realme (0,7×) — Faire plutôt : voix calculée par SherpaTTS (moteur vocal du système).
- [2026-12-05] Installation d'APK bloquée sur « Installation… » — Faire plutôt : fermer l'appli, redémarrer le téléphone, réessayer.
- [2026-12-05] Le pont Capacitor n'est pas injecté seul — Faire plutôt : garder app/capacitor.js (copie de @capacitor/core/dist) chargé avant app.js.
- [2026-12-05] La clé de signature est propre à Liseuse (alias « liseuse »), fournie par les secrets GitHub — Faire plutôt : ne jamais la régénérer.

## Pièges rencontrés
- [2026-12-30] v0.7.2 : Fanfan se rouvrait sur une page presque vide (fin d'une citation, avant le chapitre I), prise pour un écran noir, et la carte « En cours » passait à un autre livre. Cause : position enregistrée avant `depart`, et carte qui ignorait un livre placé exactement à `depart`. Corrigé en 0.7.3 (ouvrirDocument, rafraichirAccueil) ; test : tests/t13-reprise.py.
- [2026-12-30] Avant la v0.7.0, les retours à la ligne du code d'un EPUB coupaient les phrases (faux paragraphes, pauses de la voix). Les EPUB fabriqués pour les tests ne le montraient pas : essayer aussi de vrais livres.
- [2026-12-20] v0.6.0 : sur le téléphone, l'écran d'écoute dépassait en bas et à droite (texte agrandi par Android, tailles fixes en px). Corrigé en 0.6.1.
- [2026-12-20] v0.3.0 : « Reader.appInfo() is not implemented on android » dans Réglages › Mise à jour. Cause : test `if (Lecteur.appInfo)` toujours vrai sur le plugin natif. Corrigé en 0.3.2 (version lue par App.getInfo()).
