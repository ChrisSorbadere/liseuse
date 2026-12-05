// T5 — nettoyage d'un PDF : en-têtes, pieds de page, numéros, coupures de mots, colonnes
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assemblerPage, nettoyerPages } from '../app/lib/pdf.js';

const L = (text, x, y, w = 200) => ({ str: text, x, y, w, h: 10 });

test('lignes regroupées par hauteur, de haut en bas', () => {
  const lignes = assemblerPage([L('monde.', 120, 700), L('Bonjour le', 50, 700), L('Suite.', 50, 680)], 600);
  assert.deepEqual(lignes.map((l) => l.texte), ['Bonjour le monde.', 'Suite.']);
});

test('deux colonnes : colonne gauche lue entièrement avant la droite', () => {
  const items = [];
  for (let i = 0; i < 12; i++) {
    items.push(L(`gauche ${i}`, 40, 700 - i * 14, 220));
    items.push(L(`droite ${i}`, 320, 700 - i * 14, 220));
  }
  const lignes = assemblerPage(items, 600).map((l) => l.texte);
  assert.equal(lignes[0], 'gauche 0');
  assert.equal(lignes[11], 'gauche 11');
  assert.equal(lignes[12], 'droite 0');
});

test('en-têtes, pieds de page et numéros répétés retirés ; mots coupés recollés', () => {
  const pages = [];
  for (let p = 1; p <= 5; p++) {
    pages.push([
      { texte: 'Rapport annuel 2026 — Lycée', y: 800, haut: true },
      { texte: `Paragraphe de la page ${p}, avec un exem-`, y: 700 },
      { texte: `ple coupé en fin de ligne (passage ${p}).`, y: 686 },
      { texte: `Page ${p} / 5`, y: 40 },
    ]);
  }
  const texte = nettoyerPages(pages);
  assert.ok(!texte.includes('Rapport annuel'), 'en-tête retiré');
  assert.ok(!/Page \d/.test(texte), 'numéro de page retiré');
  assert.match(texte, /avec un exemple coupé en fin de ligne \(passage 3\)\./);
  assert.equal((texte.match(/Paragraphe/g) || []).length, 5);
});

test('un vrai paragraphe qui apparaît une seule fois en haut de page est conservé', () => {
  const pages = [[{ texte: 'Introduction', y: 800 }, { texte: 'Texte.', y: 700 }], [{ texte: 'Autre titre', y: 800 }, { texte: 'Texte deux.', y: 700 }]];
  const t = nettoyerPages(pages);
  assert.match(t, /Introduction/);
  assert.match(t, /Autre titre/);
});
