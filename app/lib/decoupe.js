// Découpe un texte en phrases à lire (une phrase = une unité envoyée au moteur vocal).
const ABREV = new Set(['m', 'mm', 'mme', 'mmes', 'mlle', 'dr', 'pr', 'st', 'ste', 'sr', 'sra', 'srta', 'sres', 'dra', 'd', 'dña', 'ud', 'uds', 'etc', 'p', 'pp', 'cf', 'ex', 'vol', 'chap', 'n', 'no', 'núm', 'av', 'apr', 'j.-c', 'c', 'art', 'fig', 'env', 'vs', 'ibid', 'op', 'cit', 'ed', 'éd', 'trad', 'coord', 'dir', 'tél', 'tel', 'gral', 'lic', 'ing', 'prof']);
const MAX = 300;

function finDePhrase(texte, i) {
  // i = index du signe de ponctuation. Renvoie l'index après la fin de phrase, ou -1.
  const ch = texte[i];
  let j = i + 1;
  if (ch === '.') {
    if (texte[i + 1] === '.' ) return -1; // « ... » géré au dernier point
    if (/\d/.test(texte[i - 1] || '') && /\d/.test(texte[i + 1] || '')) return -1; // 3.5
    const mot = (texte.slice(0, i).match(/([\p{L}.-]+)$/u) || [, ''])[1].toLowerCase();
    if (ABREV.has(mot) || ABREV.has(mot.replace(/\.$/, ''))) return -1;
    if (/^\p{L}$/u.test(mot)) return -1; // initiale : « J. Verne »
  }
  while (j < texte.length && /[.!?…»"”’)\]]/.test(texte[j])) j++;
  const ferme = texte.slice(j).match(/^\s+[»”]+/); // guillemet fermant précédé d'une espace (usage français)
  if (ferme) {
    const apres = texte.slice(j + ferme[0].length).trimStart();
    if (!apres || /^[\p{Lu}«¿¡"“—–-]/u.test(apres)) return j + ferme[0].length; // la phrase se termine après le guillemet
    return -1; // « Vraiment ? » dit-elle : la phrase continue
  }
  if (j < texte.length && !/\s/.test(texte[j])) return -1; // pas d'espace après : « www.site.fr »
  return j;
}

function couperLongue(phrase) {
  if (phrase.length <= MAX) return [phrase];
  const morceaux = [];
  let reste = phrase;
  while (reste.length > MAX) {
    const zone = reste.slice(0, MAX);
    let k = Math.max(zone.lastIndexOf(', '), zone.lastIndexOf('; '), zone.lastIndexOf(': '), zone.lastIndexOf(' — '));
    if (k < MAX / 3) k = zone.lastIndexOf(' ');
    if (k <= 0) k = MAX - 1;
    morceaux.push(reste.slice(0, k + 1).trim());
    reste = reste.slice(k + 1).trim();
  }
  if (reste) morceaux.push(reste);
  return morceaux;
}

// Découpe par paragraphe : un tableau de phrases pour chaque paragraphe non vide.
export function decouperParagraphes(texte) {
  const paras = [];
  for (const para of String(texte || '').split(/\n+/)) {
    const t = para.replace(/\s+/g, ' ').trim();
    if (!t) continue;
    const res = [];
    let debut = 0;
    for (let i = 0; i < t.length; i++) {
      if (!/[.!?…]/.test(t[i])) continue;
      const fin = finDePhrase(t, i);
      if (fin < 0) continue;
      res.push(t.slice(debut, fin).trim());
      debut = fin;
      i = fin - 1;
    }
    if (debut < t.length) res.push(t.slice(debut).trim());
    const propres = res
      .map((s) => s.replace(/^[^\p{L}\p{N}«¿¡"“(—–-]+/u, '').trim())
      .filter((s) => /[\p{L}\p{N}]/u.test(s))
      .flatMap(couperLongue);
    if (propres.length) paras.push(propres);
  }
  return paras;
}

export function decouper(texte) {
  return decouperParagraphes(texte).flat();
}
