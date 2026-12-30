// Reconnaître le même livre dans deux éditions différentes, et y retrouver sa place.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { memeTitre, memeTexte, memeEndroit } from '../app/lib/document.js';
const noms = ['Élodie', 'Marthe', 'l\'œuvre', 'Jean-Marc', 'la forêt', 'septembre', 'l\'hôtel', 'le garçon'], verbes = ['regardait', 'oubliait', 'cherchait', 'n\'aimait pas', 'retrouvait'];
const livre = (g) => Array.from({ length: 900 }, (_, i) => `${noms[(i * g) % 8]} ${verbes[(i * 3 + g) % 5]} ${noms[(i * 5 + 2) % 8]} depuis ${i * g + 11} jours, et c'était « bien » ainsi.`);
const a = livre(7);
// autre édition : apostrophes et guillemets différents, pages de garde en plus, phrases réunies, une coquille sur dix
const b = ['Édition numérique.', 'Tous droits réservés à l’éditeur.', ...a.map((p, i) => p.replace(/'/g, '’').replace('« bien »', '“bien”').replace('depuis', i % 10 ? 'depuis' : 'depvis'))];
const autreLivre = livre(13).map((p) => p.replace('depuis', 'sans attendre').replace("et c'était « bien » ainsi", 'puis sortait vers minuit'));
const c = []; for (let i = 0; i < b.length; i += 2) c.push(b.slice(i, i + 2).join(' '));

test('autre édition reconnue, autre livre refusé', () => {
  assert.equal(memeTexte(a, b), true);
  assert.equal(memeTexte(c, a), true);
  assert.equal(memeTexte(a, autreLivre), false);
  assert.equal(memeTexte(a, a.slice(0, 400)), false);
});
test('même place dans l’autre édition', () => {
  for (const i of [0, 21, 300, 895]) { assert.equal(memeEndroit(a, i, b), i + 2); assert.equal(memeEndroit(a, i, c), Math.floor((i + 2) / 2)); }
});
test('titre et auteur', () => {
  const l = (titre, auteur) => ({ type: 'epub', titre, auteur });
  assert.equal(memeTitre(l('Fanfan', 'Alexandre Jardin'), l('FANFAN ', 'Jardin, Alexandre')), true);
  assert.equal(memeTitre(l('L’Île', ''), l('L\'île (1)', 'X. Auteur')), true);
  assert.equal(memeTitre(l('Fanfan', 'Alexandre Jardin'), l('Fanfan', 'Victor Hugo')), false);
  assert.equal(memeTitre(l('Tome 1', 'A. Bon'), l('Tome 2', 'A. Bon')), false);
});
