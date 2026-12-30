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

// Lettres et chiffres seulement, sans accents : deux éditions diffèrent souvent par leurs apostrophes, tirets ou espaces.
const lettres = (t) => String(t || '').toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae').normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, '');

// Même endroit dans une autre version du texte : on y cherche les mots de la position, au plus près de l'endroit attendu.
export function memeEndroit(anciennes, position, nouvelles) {
  const la = anciennes.map(lettres), ln = nouvelles.map(lettres);
  const a = la.join(''), b = ln.join('');
  const but = la.slice(0, position).join('').length;
  let cible = Math.round(but * (a.length ? b.length / a.length : 0));
  if (a === b) cible = but;
  else {
    for (let n = 0; n <= 40; n++) { // d'abord les mots qui suivent, puis ceux qui précèdent
      const d = n <= 20 ? n * 30 : (20 - n) * 30;
      const repere = but + d < 0 ? '' : a.slice(but + d, but + d + 30);
      if (repere.length < 30) continue;
      let mieux = -1;
      for (let k = b.indexOf(repere); k >= 0; k = b.indexOf(repere, k + 1)) if (mieux < 0 || Math.abs(k - cible - d) < Math.abs(mieux - cible - d)) mieux = k;
      if (mieux >= 0) { cible = Math.max(0, mieux - d); break; }
    }
  }
  let vu = 0;
  for (let i = 0; i < ln.length; i++) { vu += ln[i].length; if (vu > cible) return i; }
  return nouvelles.length - 1;
}

const mots = (t) => lettresEtEspaces(t).split(' ').filter(Boolean);
const lettresEtEspaces = (t) => String(t || '').split(/[^\p{L}\p{M}\p{N}]+/u).map(lettres).join(' ').trim();
// Même titre ; même auteur, dans n'importe quel ordre (« Alexandre Jardin » ou « Jardin, Alexandre »)
export function memeTitre(a, b) {
  const titre = (d) => mots(String(d.titre || '').replace(/\s*\(\d+\)\s*$/, '')).join(' ');
  const x = mots(a.auteur), y = mots(b.auteur);
  return a.type === b.type && titre(a) === titre(b) && (!x.length || !y.length || x.some((m) => m.length > 2 && y.includes(m)));
}
// Même livre : des passages pris tout au long du texte doivent se retrouver (deux tomes peuvent porter le même titre).
export function memeTexte(p1, p2) {
  let a = lettres(p1.join(' ')), b = lettres(p2.join(' '));
  if (a.length > b.length) [a, b] = [b, a];
  if (!a || a.length / b.length < 0.7) return false;
  if (a === b) return true;
  if (a.length < 400) return b.includes(a);
  const N = 40;
  let trouves = 0;
  for (let k = 0; k < N; k++) { const i = Math.floor(((a.length - 25) * k) / N); if (b.includes(a.slice(i, i + 25))) trouves++; }
  return trouves >= N * 0.4;
}
