// Construit le document lisible : liste de phrases + chapitres (index de la 1re phrase)
// + paragraphes (index de la 1re phrase de chaque paragraphe, pour le mode Lire) + langue
// + styles { phrase: [[début, fin, 1 italique | 2 gras]] }, images [{ chapitre, avant, src, alt }], depart (phrase où commence le texte).
import { decouperParagraphes } from './decoupe.js';
import { detecterLangue } from './langue.js';
import { chapitreDepart } from './depart.js';

export function construireDocument(lu, { nomFichier = '', type = '' } = {}) {
  const phrases = [];
  const chapitres = [];
  const paragraphes = [];
  const styles = {};
  const images = [];
  const gardes = [];
  for (const c of lu.chapitres) {
    const paras = decouperParagraphes(c.texte);
    if (!paras.length) continue;
    chapitres.push({ titre: c.titre, debut: phrases.length });
    gardes.push(c);
    const premierPara = paragraphes.length;
    for (const p of paras) { paragraphes.push(phrases.length); phrases.push(...p); }
    placer(c, phrases, paragraphes.slice(premierPara), chapitres.length - 1, styles, images);
  }
  const echantillon = phrases.slice(0, 400).join(' ');
  const langue = ['fr', 'es'].includes(lu.langueDeclaree) ? lu.langueDeclaree : detecterLangue(echantillon);
  const titre = lu.titre || nomFichier.replace(/\.(pdf|epub)$/i, '').replace(/[_]+/g, ' ').trim() || 'Sans titre';
  const auteur = /^(anonymous|unknown|inconnu|desconocido)$/i.test(lu.auteur || '') ? '' : (lu.auteur || '');
  const depart = type === 'epub' && chapitres.length
    ? chapitres[chapitreDepart(chapitres.map((c, i) => ({ ...gardes[i], phrases: (i + 1 < chapitres.length ? chapitres[i + 1].debut : phrases.length) - c.debut })), titre)].debut : 0;
  return { titre, auteur, type, langue, chapitres, phrases, paragraphes, styles, images, depart };
}

// Retrouve chaque phrase dans le texte du chapitre (sans les espaces) pour y reporter italique, gras et images.
function placer(c, phrases, paras, chapitre, styles, images) {
  if (!(c.styles && c.styles.length) && !(c.images && c.images.length)) return;
  const flux = c.texte.replace(/\s+/g, '');
  const debutDe = new Map();
  let curseur = 0, k = 0;
  for (let i = paras[0]; i < phrases.length; i++) {
    const compacte = phrases[i].replace(/\s+/g, '');
    const a = flux.indexOf(compacte, curseur);
    if (a < 0) continue;
    const b = a + compacte.length;
    curseur = b;
    debutDe.set(i, a);
    while (k < c.styles.length && c.styles[k][1] <= a) k++;
    for (let j = k; j < c.styles.length && c.styles[j][0] < b; j++) {
      const [x, y, f] = c.styles[j];
      const d = placeReelle(phrases[i], Math.max(x, a) - a), e = placeReelle(phrases[i], Math.min(y, b) - a - 1) + 1;
      (styles[i] ||= []).push([d, e, f]);
    }
  }
  for (const im of c.images) {
    const p = paras.find((i) => debutDe.has(i) && debutDe.get(i) >= im.pos);
    images.push({ chapitre, avant: p === undefined ? phrases.length : p, src: im.src, alt: im.alt });
  }
}
// Position dans la phrase du n-ième caractère hors espaces
function placeReelle(phrase, n) {
  for (let i = 0; i < phrase.length; i++) if (!/\s/.test(phrase[i]) && n-- === 0) return i;
  return phrase.length;
}

// Avancement de 0 à 1, compté à partir du vrai début du texte
export function avancement(position, total, depart = 0) {
  return total > depart ? Math.max(0, Math.min(1, (position - depart) / (total - depart))) : 0;
}

export function chapitreDe(doc, index) {
  let c = 0;
  for (let i = 0; i < doc.chapitres.length; i++) if (doc.chapitres[i].debut <= index) c = i;
  return c;
}

// Même endroit dans un texte identique découpé en d'autres phrases (compté en caractères hors espaces)
export function memeEndroit(anciennes, position, nouvelles) {
  const n = (p) => p.replace(/\s+/g, '').length;
  let but = 0, vu = 0;
  for (let i = 0; i < Math.min(position, anciennes.length); i++) but += n(anciennes[i]);
  for (let i = 0; i < nouvelles.length; i++) { vu += n(nouvelles[i]); if (vu > but) return i; }
  return nouvelles.length - 1;
}

// Titre et auteur ramenés à l'essentiel : sans accents, ponctuation ni « (1) » ajouté par un téléchargement
const essentiel = (t) => String(t || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s*\(\d+\)\s*$/, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
export function memeTitre(a, b) {
  const x = essentiel(a.auteur), y = essentiel(b.auteur);
  return a.type === b.type && a.langue === b.langue && essentiel(a.titre) === essentiel(b.titre) && (!x || !y || x === y);
}
// Même livre : le texte aussi doit correspondre (deux tomes ou deux rapports peuvent porter le même titre).
export function memeTexte(p1, p2) {
  const a = p1.join('').replace(/\s+/g, ''), b = p2.join('').replace(/\s+/g, '');
  if (!a || !b || Math.min(a.length, b.length) / Math.max(a.length, b.length) < 0.9) return false;
  if (a === b) return true;
  let trouves = 0;
  for (let k = 1; k <= 9; k++) { const i = Math.floor((a.length * k) / 10); if (b.includes(a.slice(i, i + 40))) trouves++; }
  return trouves >= 7;
}
