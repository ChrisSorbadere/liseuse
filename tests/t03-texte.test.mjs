// T3 — découpage en phrases et détection de la langue (logique pure)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decouper } from '../app/lib/decoupe.js';
import { detecterLangue } from '../app/lib/langue.js';

test('découpe simple', () => {
  assert.deepEqual(decouper('Bonjour. Comment vas-tu ? Très bien !'), ['Bonjour.', 'Comment vas-tu ?', 'Très bien !']);
});
test('abréviations et nombres ne coupent pas', () => {
  const r = decouper('M. Dupont est arrivé à 3.5 km du port. Mme Durand aussi. Le Sr. García llegó.');
  assert.deepEqual(r, ['M. Dupont est arrivé à 3.5 km du port.', 'Mme Durand aussi.', 'Le Sr. García llegó.']);
});
test('points de suspension et guillemets', () => {
  assert.deepEqual(decouper('Il hésita… « Vraiment ? » dit-elle. Oui.'), ['Il hésita…', '« Vraiment ? » dit-elle.', 'Oui.']);
});
test('espagnol : ¿ ¡', () => {
  assert.deepEqual(decouper('¿Qué tal? ¡Muy bien! Gracias.'), ['¿Qué tal?', '¡Muy bien!', 'Gracias.']);
});
test('phrase trop longue coupée aux virgules', () => {
  const long = Array.from({ length: 40 }, (_, i) => `élément numéro ${i}`).join(', ') + '.';
  const r = decouper(long);
  assert.ok(r.length > 1);
  assert.ok(r.every((s) => s.length <= 320), 'aucun morceau > 320 caractères');
  assert.equal(r.join(' ').replace(/\s+/g, ' '), long);
});
test('texte vide ou sans lettres', () => {
  assert.deepEqual(decouper(''), []);
  assert.deepEqual(decouper('  ***  12 '), ['12']);
  assert.deepEqual(decouper(' * * * '), []);
});
test('langue : français', () => {
  assert.equal(detecterLangue("Le professeur relit ses notes : aujourd'hui, il parlera des grandes découvertes et de ces navigateurs qui ont quitté les ports."), 'fr');
});
test('langue : espagnol', () => {
  assert.equal(detecterLangue('El profesor relee sus apuntes: hoy hablará de los grandes descubrimientos y de aquellos navegantes que salieron de los puertos.'), 'es');
});
test('langue : texte vide → français par défaut', () => {
  assert.equal(detecterLangue(''), 'fr');
});
test('guillemet fermant en fin de phrase', () => {
  assert.deepEqual(decouper('Il dit : « C\'est fini. » Puis il partit.'), ['Il dit : « C\'est fini. »', 'Puis il partit.']);
});
