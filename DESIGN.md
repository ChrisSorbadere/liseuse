# Liseuse — design

## Direction retenue : « Studio » (choisie par Chris le 20/12/2026)
Un appareil audio haut de gamme, sombre : l'écoute est l'usage principal (voiture, lit, promenade, écran souvent sombre).

## Palette (variables dans `app/style.css`, `:root`)
| Rôle | Couleur |
|---|---|
| Fond | `#0f1113` (léger halo `#1a1d21` en haut) |
| Surfaces | `#181b1f`, `#23272c`, creux de l'écran LCD `#0b0d0e` |
| Texte | `#ecebe6`, secondaire `#b3b9c0`, discret `#969ca3` (jamais plus sombre : illisible en petit) |
| Laiton (action principale) | `#d9a84e` (dégradé `#e3b45a` → `#c4913a`) |
| Vert phosphore (progression, voix) | `#8fe3b4` |
| Erreur | `#ef8f7d` |

## Polices (licence OFL, dans `app/vendor/fonts/`)
- Manrope 500/700 : interface.
- JetBrains Mono 500 : étiquettes, compteurs, chiffres.
- Literata 400/600 : texte des livres (écran LCD et mode Lire).

## Icônes
Lucide (licence ISC), SVG inline, trait 1,75 — `app/icones.js`. Aucun emoji dans l'interface.

## Signature
- **Forme d'onde** du livre : une barre par groupe de phrases, hauteur = longueur moyenne des phrases ; la partie déjà écoutée s'allume en vert phosphore.
- **Cadran de vitesse** (0,6× à 2,0×) qu'on tourne du doigt ; le curseur caché `#vitesse` reste la référence (clavier, lecteurs d'écran).

## Couvertures
Format livre 2:3. Sans image : initiale du titre en Literata, laiton sur fond sombre.

## Mode Lire
Garde ses quatre thèmes de lecture (Papier, Sépia, Nuit, Noir) : la page de livre n'a pas à ressembler à l'appareil.

## On s'interdit
Emojis comme icônes, violet, verre dépoli, couleurs en dur hors des variables, animations autres que `transform`/`opacity`/couleur (et rien sous `prefers-reduced-motion`).
