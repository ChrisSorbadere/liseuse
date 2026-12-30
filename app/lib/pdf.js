// Lit le texte d'un PDF dans l'ordre de lecture et retire ce qui ne doit pas être lu
// (en-têtes, pieds de page, numéros de page), en recollant les mots coupés.

// Regroupe les morceaux de texte d'une page en lignes ; gère une mise en page à 2 colonnes.
export function assemblerPage(items, largeur) {
  const morceaux = items.filter((it) => it.str && it.str.trim());
  if (!morceaux.length) return [];
  const milieuG = largeur * 0.45, milieuD = largeur * 0.55;
  const gauche = morceaux.filter((it) => it.x + it.w <= milieuD && it.x < milieuG);
  const droite = morceaux.filter((it) => it.x >= milieuG);
  const traverse = morceaux.filter((it) => it.x < milieuG && it.x + it.w > milieuD);
  const deuxColonnes = gauche.length >= 5 && droite.length >= 5 && traverse.length <= morceaux.length * 0.1;
  const colonnes = deuxColonnes ? [[...gauche, ...traverse.filter((t) => t.y > Math.max(...gauche.map((g) => g.y)))], droite] : [morceaux];
  const lignes = [];
  for (const col of colonnes) {
    const tri = [...col].sort((a, b) => b.y - a.y || a.x - b.x);
    let courante = null;
    for (const it of tri) {
      const tol = Math.max(2, (it.h || 10) * 0.5);
      if (courante && Math.abs(courante.y - it.y) <= tol) courante.items.push(it);
      else { courante = { y: it.y, items: [it] }; lignes.push(courante); }
    }
  }
  return lignes.map((l) => ({
    y: l.y,
    texte: l.items.sort((a, b) => a.x - b.x).map((i) => i.str).join(' ').replace(/\s+/g, ' ').trim(),
  })).filter((l) => l.texte);
}

const NUM_PAGE = /^(page|p\.|pág(ina)?\.?)?\s*[-–—]?\s*\d{1,4}\s*[-–—]?\s*((\/|sur|de|of)\s*\d{1,4})?$/i;
const norm = (t) => t.toLowerCase().replace(/\d+/g, '#').replace(/\s+/g, ' ').trim();

// Retire en-têtes / pieds de page répétés et numéros de page. pages = [[{texte, y}]]
// Ligne extrême (1re / dernière) : répétée « aux chiffres près » (numéros, dates).
// Ligne suivante (2e / avant-dernière) : seulement si la ligne extrême est retirée et qu'elle se répète à l'identique.
export function filtrerPages(pages) {
  const exacte = (t) => t.replace(/\s+/g, ' ').trim().toLowerCase();
  const cpt = { n: new Map(), e: new Map() };
  const ajoute = (m, k) => m.set(k, (m.get(k) || 0) + 1);
  for (const p of pages) {
    const vus = { n: new Set(), e: new Set() };
    for (const l of [p[0], p[1], p[p.length - 2], p[p.length - 1]]) {
      if (!l) continue;
      vus.n.add(norm(l.texte)); vus.e.add(exacte(l.texte));
    }
    vus.n.forEach((k) => ajoute(cpt.n, k)); vus.e.forEach((k) => ajoute(cpt.e, k));
  }
  const seuil = Math.max(2, Math.ceil(pages.length * 0.4));
  const repetee = (l, extreme) => NUM_PAGE.test(l.texte.trim())
    || (extreme ? (cpt.n.get(norm(l.texte)) || 0) >= seuil : (cpt.e.get(exacte(l.texte)) || 0) >= seuil);
  return pages.map((p) => {
    let debut = 0, fin = p.length;
    if (p.length && repetee(p[0], true)) { debut = 1; if (p.length > 1 && repetee(p[1], false)) debut = 2; }
    if (fin - 1 >= debut && repetee(p[fin - 1], true)) { fin--; if (fin - 1 >= debut && repetee(p[fin - 1], false)) fin--; }
    return p.slice(debut, fin);
  });
}

// Assemble des lignes en texte continu : mots coupés recollés, titres isolés sur leur propre ligne.
export function joindreLignes(lignes) {
  let out = '';
  for (let i = 0; i < lignes.length; i++) {
    const t = lignes[i];
    const suivante = lignes[i + 1] || '';
    out += t;
    if (!suivante) break;
    if (/\p{L}-$/u.test(t) && /^\p{Ll}/u.test(suivante)) { out = out.slice(0, -1); continue; }
    const finPhrase = /[.!?…:»”"]$/.test(t);
    const titre = !finPhrase && t.length < 70 && /^[\p{Lu}\d«¿¡"“—–-]/u.test(suivante) && !/[,;]$/.test(t);
    out += (finPhrase && /^[\p{Lu}«¿¡"“—–-]/u.test(suivante)) || titre ? '\n' : ' ';
  }
  return out;
}

export function nettoyerPages(pages) {
  return joindreLignes(filtrerPages(pages).flat().map((l) => l.texte));
}

async function pageDeDestination(doc, dest) {
  try {
    const d = typeof dest === 'string' ? await doc.getDestination(dest) : dest;
    if (!d || !d[0]) return null;
    return typeof d[0] === 'number' ? d[0] : await doc.getPageIndex(d[0]);
  } catch { return null; }
}

// vignette (facultatif) : reçoit la première page et renvoie l'image de couverture.
export async function lirePdf(buffer, pdfjsLib, vignette) {
  let doc;
  try { doc = await pdfjsLib.getDocument({ data: new Uint8Array(buffer) }).promise; } catch (e) {
    if (e && e.name === 'PasswordException') throw new Error('PDF protégé par un mot de passe');
    throw new Error('PDF illisible : le fichier est abîmé ou n\'est pas un PDF');
  }
  const pages = [];
  let caracteres = 0;
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const { width } = page.getViewport({ scale: 1 });
    const contenu = await page.getTextContent();
    const items = contenu.items.map((it) => ({ str: it.str, x: it.transform[4], y: it.transform[5], w: it.width, h: it.height || Math.abs(it.transform[3]) }));
    const lignes = assemblerPage(items, width);
    caracteres += lignes.reduce((a, l) => a + l.texte.length, 0);
    pages.push(lignes);
    page.cleanup();
  }
  if (caracteres < 30 * doc.numPages) {
    const err = new Error('Ce PDF ne contient pas de texte (document scanné ou images) : il n\'y a rien à lire pour l\'instant.');
    err.code = 'scan';
    throw err;
  }
  const propres = filtrerPages(pages);

  // Chapitres d'après les signets du PDF (premier niveau), sinon un seul bloc.
  let debuts = [];
  try {
    const plan = await doc.getOutline();
    for (const e of plan || []) {
      const p = await pageDeDestination(doc, e.dest);
      if (p != null && e.title) debuts.push({ titre: e.title.trim(), page: p });
    }
  } catch { debuts = []; }
  debuts = debuts.sort((a, b) => a.page - b.page).filter((d, i, arr) => i === 0 || d.page !== arr[i - 1].page);
  let meta = {};
  try { meta = (await doc.getMetadata()).info || {}; } catch { }

  const chapitres = [];
  if (!debuts.length) chapitres.push({ titre: 'Début', texte: joindreLignes(propres.flat().map((l) => l.texte)) });
  else {
    if (debuts[0].page > 0) debuts.unshift({ titre: 'Début', page: 0 });
    debuts.forEach((d, i) => {
      const fin = i + 1 < debuts.length ? debuts[i + 1].page : propres.length;
      const texte = joindreLignes(propres.slice(d.page, fin).flat().map((l) => l.texte));
      if (/[\p{L}\p{N}]/u.test(texte)) chapitres.push({ titre: d.titre, texte });
    });
  }
  let couverture = '';
  if (vignette) { try { couverture = await vignette(await doc.getPage(1)); } catch { /* sans couverture */ } }
  try { await (doc.destroy ? doc.destroy() : doc.loadingTask?.destroy()); } catch { }
  return { titre: (meta.Title || '').trim(), auteur: (meta.Author || '').trim(), langueDeclaree: '', chapitres, couverture };
}
