// Début du texte : on saute les pages du début, jamais un vrai chapitre.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chapitreDepart, estLiminaire } from '../app/lib/depart.js';
import { secondesRestantes, duree } from '../app/lib/duree.js';
const l = (...x) => x.map(([titre, phrases, plus]) => ({ titre, phrases, ...plus }));

test('roman classique : couverture, copyright, dédicace, préface', () => {
  assert.equal(chapitreDepart(l(['Couverture', 1], ['Copyright', 5], ['Dédicace', 1], ['Préface', 40], ['Chapitre 1', 200], ['Chapitre 2', 200])), 4);
});
test('chapitres sans numéro : le premier vrai chapitre n’est pas sauté', () => {
  assert.equal(chapitreDepart(l(['Couverture', 1], ['Préface', 30], ['La maison du port', 200], ['Le départ', 200], ['Partie 1', 20])), 2);
});
test('chiffres romains, prologue, espagnol', () => {
  assert.equal(chapitreDepart(l(['Du même auteur', 5], ['Avant-propos', 20], ['I', 200], ['II', 200])), 2);
  assert.equal(chapitreDepart(l(['Portada', 1], ['Índice', 20], ['Dedicatoria', 1], ['Prólogo', 60], ['Capítulo 1', 200])), 3);
});
test('page de titre hors sommaire et page courte avant le chapitre 1', () => {
  assert.equal(chapitreDepart(l(['Le Voyage', 4, { horsSommaire: true }], ['« Partir, c’est mourir »', 2], ['Chapitre 1', 200])), 2);
});
test('rien à sauter, ou tout à sauter : on commence au début', () => {
  assert.equal(chapitreDepart(l(['Chapitre 1', 100], ['Chapitre 2', 100])), 0);
  assert.equal(chapitreDepart(l(['Introduction', 80], ['Méthode', 100])), 0);
  assert.equal(chapitreDepart(l(['Préface', 100], ['Remerciements', 10])), 0);
  assert.equal(chapitreDepart(l(['Préface', 300], ['Suite', 100])), 0);
});
test('début indiqué par l’éditeur', () => {
  assert.equal(chapitreDepart(l(['Couverture', 1], ['Repères', 20], ['Le départ', 300, { declare: true }], ['La mer', 200])), 2);
  assert.equal(chapitreDepart(l(['Un', 200], ['Deux', 200, { declare: true }], ['Trois', 200])), 0);
});
test('titres de vrais chapitres qui ressemblent à des liminaires', () => {
  for (const t of ['Table rase', 'Citations et révoltes', 'Titre de gloire', 'Index brisé', 'La présentation au roi', 'Couverture nuageuse']) assert.equal(estLiminaire(t), false, t);
  for (const t of ['PRÉFACE', 'Préface de Victor Hugo', 'Note de l’éditeur', 'Table des matières', 'À propos de l’auteur', 'Nota del traductor']) assert.equal(estLiminaire(t), true, t);
});
test('temps restant', () => {
  const p = Array(100).fill('x'.repeat(90));
  globalThis.localStorage = { getItem: () => null, setItem() {} };
  assert.equal(secondesRestantes(p, 0, { vitesse: 1 }), 600);
  assert.equal(secondesRestantes(p, 50, { vitesse: 2 }), 150);
  assert.deepEqual([20, 600, 12000].map(duree), ['moins d’1 min', '10 min', '3 h 20']);
});
