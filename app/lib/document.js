// Construit le document lisible : liste de phrases + chapitres (index de la 1re phrase)
// + paragraphes (index de la 1re phrase de chaque paragraphe, pour le mode Lire) + langue.
import { decouperParagraphes } from './decoupe.js';
import { detecterLangue } from './langue.js';

export function construireDocument(lu, { nomFichier = '', type = '' } = {}) {
  const phrases = [];
  const chapitres = [];
  const paragraphes = [];
  for (const c of lu.chapitres) {
    const paras = decouperParagraphes(c.texte);
    if (!paras.length) continue;
    chapitres.push({ titre: c.titre, debut: phrases.length });
    for (const p of paras) { paragraphes.push(phrases.length); phrases.push(...p); }
  }
  const echantillon = phrases.slice(0, 400).join(' ');
  const langue = ['fr', 'es'].includes(lu.langueDeclaree) ? lu.langueDeclaree : detecterLangue(echantillon);
  const titre = lu.titre || nomFichier.replace(/\.(pdf|epub)$/i, '').replace(/[_]+/g, ' ').trim() || 'Sans titre';
  const auteur = /^(anonymous|unknown|inconnu|desconocido)$/i.test(lu.auteur || '') ? '' : (lu.auteur || '');
  return { titre, auteur, type, langue, chapitres, phrases, paragraphes };
}

export function chapitreDe(doc, index) {
  let c = 0;
  for (let i = 0; i < doc.chapitres.length; i++) if (doc.chapitres[i].debut <= index) c = i;
  return c;
}
