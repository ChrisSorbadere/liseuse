# Liseuse — Cahier des charges
Version : 1.0 — 5 décembre 2026
Nom provisoire.

## 1. But
Écouter des documents PDF et EPUB, en français et en espagnol, lus par une voix naturelle (pas « électronique »). L'écoute doit pouvoir continuer écran éteint. La solution doit être entièrement gratuite : pas d'abonnement, pas de clé d'API, pas de service payant.

Usages : documents de travail et lectures de loisir.

## 2. Utilisateurs et appareils
- Utilisateur unique : Chris.
- Appareil : smartphone realme GT Neo2 5G (Android 13, realme UI 4.0, Snapdragon 870).
- Distribution : APK (la PWA est hébergée sur GitHub Pages, puis empaquetée en APK). L'installation de nouvelles PWA via Chrome est bloquée sur ce téléphone.
- Situations d'écoute : en voiture écran éteint, en lisant en même temps, au lit, en promenade.

## 3. Usages principaux (parcours)
1. **Reprendre** : à l'ouverture, l'appli affiche le document en cours et un bouton « Reprendre ». La lecture repart à la phrase exacte où elle s'était arrêtée.
2. **Ajouter un document** :
   - bouton « + » : sélecteur de fichiers d'Android (mémoire du téléphone ou Google Drive) ;
   - « Partager vers Liseuse » depuis une pièce jointe de mail ou depuis Drive.
3. **Écouter** : l'appli détecte la langue (français ou espagnol) et lit avec la voix correspondante.
4. **Piloter la lecture** : lecture/pause, phrase précédente/suivante, vitesse, table des matières.
5. **Écran éteint** : la lecture continue. Les commandes restent accessibles depuis la notification et l'écran de verrouillage.

## 4. Écrans
- **Accueil / Reprendre** : document en cours (titre, avancement), gros bouton « Reprendre ».
- **Bibliothèque** : liste des documents ajoutés avec leur avancement. Ajout et suppression.
- **Lecteur** : texte de la page en cours, commandes de lecture, vitesse, accès à la table des matières.
- **Table des matières** : chapitres EPUB, ou signets du PDF s'il en a.
- **Réglages** : vitesse par défaut, gestion des voix téléchargées (place occupée).

## 5. Données (contenu, stockage, confidentialité)
- Bibliothèque interne sur le téléphone (IndexedDB) : copie des fichiers, position de lecture (chapitre + phrase), langue détectée, vitesse.
- Modèles de voix stockés sur le téléphone après un premier téléchargement unique.
- Aucune donnée envoyée en ligne. Ni compte ni clé.
- Pas d'export en V1.

## 6. Contraintes techniques
- **Hors ligne** : obligatoire après le premier téléchargement des voix.
- **Voix** : synthèse neuronale exécutée sur le téléphone, une voix française et une voix espagnole.
  - Piste principale : Piper (voix françaises et espagnoles disponibles, environ 60 Mo par voix).
  - À comparer lors du premier test avec Kokoro.
- **Lecture EPUB** : extraction du texte et des chapitres (epub.js ou JSZip).
- **Lecture PDF** : extraction du texte avec pdf.js. Retirer les en-têtes, pieds de page et numéros de page répétés, et gérer au mieux l'ordre de lecture des colonnes.
- **Détection de la langue** : automatique, français ou espagnol.
- **Réception de fichiers partagés** : Web Share Target (fichiers PDF et EPUB).
- **Écran éteint** : générer l'audio à l'avance (tampon de quelques minutes) et le jouer via un élément audio avec Media Session. Ainsi, la lecture ne dépend pas du calcul en arrière-plan.
- **Interface** : en français.
- **Hébergement** : GitHub Pages + APK.
- **Style** : nouveau style visuel, choisi parmi 3 directions avant de coder l'interface.

## 7. Périmètre
**V1**
- EPUB et PDF contenant du texte.
- Bibliothèque interne et reprise à la bonne phrase.
- Détection automatique de la langue, une voix par langue.
- Lecture/pause, phrase précédente/suivante, vitesse, table des matières.
- Écoute écran éteint, avec commandes dans la notification.

**Plus tard**
- PDF scannés (OCR).
- Texte surligné en direct pendant la lecture.
- Minuteur de sommeil.
- Marque-pages.
- Choix entre plusieurs voix par langue.

**Hors périmètre**
- Voix en ligne ou payantes.
- Autres langues que le français et l'espagnol.
- Partage avec d'autres personnes, comptes, synchronisation entre appareils.

## 8. Critères de réussite (checklist de tests)
- [ ] J'ouvre un EPUB en français → la voix française le lit, chapitre par chapitre.
- [ ] J'ouvre un EPUB en espagnol → la voix espagnole est choisie automatiquement.
- [ ] J'ouvre un PDF de travail → le texte est lu dans l'ordre, sans les en-têtes, pieds de page ni numéros de page.
- [ ] J'ouvre un PDF scanné → un message clair indique qu'il n'y a pas de texte à lire.
- [ ] Je verrouille le téléphone → la lecture continue au moins 30 minutes sans coupure.
- [ ] Écran éteint, j'utilise la notification → pause et reprise fonctionnent.
- [ ] Je ferme l'appli puis je la rouvre → « Reprendre » repart à la bonne phrase.
- [ ] Je change la vitesse → elle s'applique sans couper la lecture, et elle est conservée.
- [ ] J'ouvre la table des matières et je choisis un chapitre → la lecture part de ce chapitre.
- [ ] Je partage une pièce jointe PDF depuis Gmail vers Liseuse → elle s'ajoute à la bibliothèque.
- [ ] Mode avion, voix déjà téléchargées → tout fonctionne.
- [ ] Premier lancement sans voix → l'appli explique le téléchargement et affiche sa taille.
- [ ] Bibliothèque vide → l'appli invite à ajouter un document.
- [ ] La voix est jugée agréable par Chris sur un vrai document de 10 minutes.

## 9. Questions ouvertes
- **Écran éteint** : la génération de l'audio en avance suffit-elle dans l'APK empaquetée (Chrome) ? À valider par un prototype en tout premier.
- **Voix** : Piper ou Kokoro ? Quelle voix précise par langue ? À choisir à l'écoute.
- **Vitesse de génération** sur le Snapdragon 870 : doit être nettement plus rapide que le temps réel.
- **PDF à colonnes** : qualité d'extraction à tester sur de vrais documents de Chris.
- **Nom définitif** de l'appli.
