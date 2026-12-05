# PIEGES — Liseuse

## À retenir
(10 lignes max, les plus importantes en haut)
- [2026-12-05] Aucune page web ne lit écran éteint sur le téléphone (Chrome, Brave) — Faire plutôt : toute lecture passe par ReaderService (natif) avec SherpaTTS.
- [2026-12-05] Piper dans le navigateur trop lent sur le realme (0,7×) — Faire plutôt : voix calculée par SherpaTTS (moteur vocal du système).
- [2026-12-05] Installation d'APK bloquée sur « Installation… » — Faire plutôt : fermer l'appli, redémarrer le téléphone, réessayer.
- [2026-12-05] Le pont Capacitor n'est pas injecté seul — Faire plutôt : garder app/capacitor.js (copie de @capacitor/core/dist) chargé avant app.js.
- [2026-12-05] La clé de signature est propre à Liseuse (alias « liseuse »), fournie par les secrets GitHub — Faire plutôt : ne jamais la régénérer.

## Pièges rencontrés
