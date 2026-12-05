// Construit le document lisible : liste de phrases + chapitres (index de la 1re phrase) + langue.
import { decouper } from './decoupe.js';
import { detecterLangue } from './langue.js';

export function construireDocument(lu, { nomFichier = '', type = '' } = {}) {
  const phrases = [];
  const chapitres = [];
  for (const c of lu.chapitres) {
    const p = decouper(c.texte);
    if (!p.length) continue;
    chapitres.push({ titre: c.titre, debut: phrases.length });
    phrases.push(...p);
  }
  const echantillon = phrases.slice(0, 400).join(' ');
  const langue = ['fr', 'es'].includes(lu.langueDeclaree) ? lu.langueDeclaree : detecterLangue(echantillon);
  const titre = lu.titre || nomFichier.replace(/\.(pdf|epub)$/i, '').replace(/[_]+/g, ' ').trim() || 'Sans titre';
  const auteur = /^(anonymous|unknown|inconnu|desconocido)$/i.test(lu.auteur || '') ? '' : (lu.auteur || '');
  return { titre, auteur, type, langue, chapitres, phrases };
}

export function chapitreDe(doc, index) {
  let c = 0;
  for (let i = 0; i < doc.chapitres.length; i++) if (doc.chapitres[i].debut <= index) c = i;
  return c;
}
