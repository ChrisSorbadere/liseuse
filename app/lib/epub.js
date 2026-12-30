// Lit un EPUB (2 ou 3) : métadonnées, ordre de lecture, table des matières, texte de chaque chapitre,
// mises en valeur (italique, gras), images et couverture.
// Les repères (styles, images) sont comptés en caractères hors espaces : ils restent justes après le nettoyage du texte.
const BLOCS = new Set(['p', 'div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'li', 'blockquote', 'section', 'article', 'tr', 'dt', 'dd', 'pre', 'figcaption', 'header', 'footer', 'aside']);
const IGNORE = new Set(['script', 'style', 'head', 'title', 'svg', 'math', 'rt', 'rp']);
const ITALIQUE = 1, GRAS = 2;
const BALISES = { i: ITALIQUE, em: ITALIQUE, cite: ITALIQUE, dfn: ITALIQUE, var: ITALIQUE, b: GRAS, strong: GRAS };

function chemin(base, rel) {
  const parts = (base.includes('/') ? base.slice(0, base.lastIndexOf('/') + 1) : '') + rel;
  const out = [];
  for (const p of decodeURIComponent(parts).split('/')) {
    if (p === '..') out.pop(); else if (p && p !== '.') out.push(p);
  }
  return out.join('/');
}
const sansAncre = (h) => h.split('#')[0];
const nom = (el) => (el.localName || el.nodeName || '').toLowerCase().replace(/^.*:/, '');

function enfants(el, n) {
  const racine = el.documentElement || el;
  return [racine, ...racine.querySelectorAll('*')].filter((e) => nom(e) === n.toLowerCase());
}
function premier(el, n) { return enfants(el, n)[0] || null; }

// Style demandé par une déclaration CSS : { met, retire } (drapeaux italique / gras)
function styleCss(decl) {
  let met = 0, retire = 0;
  const it = /font-style\s*:\s*(italic|oblique|normal)/i.exec(decl), gr = /font-weight\s*:\s*(bolder|bold|normal|\d{3})/i.exec(decl);
  if (it) { if (/normal/i.test(it[1])) retire |= ITALIQUE; else met |= ITALIQUE; }
  if (gr) { if (/bold/i.test(gr[1]) || Number(gr[1]) >= 600) met |= GRAS; else retire |= GRAS; }
  return met || retire ? { met, retire } : null;
}
// Classes en italique ou en gras dans les feuilles de style (sélecteurs simples : « .x » ou « span.x »)
export function classesDeStyle(css) {
  const regles = new Map();
  for (const m of css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const st = styleCss(m[2]);
    if (!st) continue;
    for (const sel of m[1].split(',')) {
      const c = /^\s*([a-z][\w]*)?\.([\w-]+)\s*$/i.exec(sel);
      if (c) regles.set((c[1] || '').toLowerCase() + '.' + c[2], st);
    }
  }
  return regles;
}

function parcourir(node, etat, style, titre = false) {
  for (const c of node.childNodes) {
    if (c.nodeType === 3) {
      const n = c.nodeValue.replace(/\s+/g, '').length;
      if (style && n) {
        const d = etat.styles[etat.styles.length - 1];
        if (d && d[1] === etat.n && d[2] === style) d[1] += n; else etat.styles.push([etat.n, etat.n + n, style]);
      }
      etat.n += n;
      etat.acc.push(c.nodeValue.replace(/\s+/g, ' ')); // un retour à la ligne dans le fichier n'est pas un nouveau paragraphe
    } else if (c.nodeType === 1) {
      const n = nom(c);
      if (n === 'img' || n === 'svg') {
        const im = n === 'img' ? c : premier(c, 'image');
        const src = im && (im.getAttribute('src') || im.getAttribute('xlink:href') || im.getAttribute('href'));
        if (src) etat.images.push({ pos: etat.n, src, alt: (im.getAttribute('alt') || '').trim() });
        continue;
      }
      if (IGNORE.has(n)) continue;
      if (n === 'br') { etat.acc.push('\n'); continue; }
      let st = style;
      const enTitre = titre || /^h[1-6]$/.test(n);
      st |= BALISES[n] || 0;
      for (const cl of (c.getAttribute('class') || '').split(/\s+/)) {
        for (const r of cl ? [etat.regles.get('.' + cl), etat.regles.get(n + '.' + cl)] : []) if (r) st = (st | r.met) & ~r.retire;
      }
      const r = styleCss(c.getAttribute('style') || '');
      if (r) st = (st | r.met) & ~r.retire;
      if (enTitre) st &= ~GRAS; // les titres sont déjà en gras
      const bloc = BLOCS.has(n);
      if (bloc) etat.acc.push('\n');
      parcourir(c, etat, st, enTitre);
      if (bloc) etat.acc.push('\n');
    }
  }
}

function extraire(doc, regles = new Map()) {
  const etat = { acc: [], n: 0, styles: [], images: [], regles };
  parcourir(premier(doc, 'body') || doc.documentElement || doc, etat, 0);
  const texte = etat.acc.join('')
    .replace(/[ \t\u00a0]+/g, ' ')
    .split('\n').map((l) => l.trim()).filter(Boolean).join('\n');
  return { texte, styles: etat.styles, images: etat.images, n: etat.n };
}
export function htmlEnTexte(doc) { return extraire(doc).texte; }

export async function lireEpub(buffer, { JSZip, DOMParser }) {
  let zip;
  try { zip = await JSZip.loadAsync(buffer); } catch { throw new Error('EPUB illisible : le fichier est abîmé ou n\'est pas un EPUB'); }
  const lire = async (p) => { const f = zip.file(p); if (!f) throw new Error('EPUB illisible : fichier manquant ' + p); return f.async('string'); };
  const xml = (s) => new DOMParser().parseFromString(s, 'text/xml');
  const xhtml = (s) => new DOMParser().parseFromString(s, /<html[\s>]/i.test(s) ? 'application/xhtml+xml' : 'text/html');

  const container = xml(await lire('META-INF/container.xml'));
  const rf = premier(container, 'rootfile');
  if (!rf) throw new Error('EPUB illisible : container.xml incomplet');
  const opfPath = rf.getAttribute('full-path');
  const opf = xml(await lire(opfPath));
  const meta = (n) => { const e = premier(opf, n); return e ? e.textContent.trim() : ''; };

  const manifeste = {};
  let navHref = null;
  for (const it of enfants(opf, 'item')) {
    const href = chemin(opfPath, it.getAttribute('href'));
    manifeste[it.getAttribute('id')] = { href, type: it.getAttribute('media-type') || '', id: it.getAttribute('id') || '', prop: it.getAttribute('properties') || '' };
    if ((it.getAttribute('properties') || '').split(/\s+/).includes('nav')) navHref = href;
  }
  const spine = premier(opf, 'spine');
  const ncxId = spine && spine.getAttribute('toc');
  const ordre = enfants(opf, 'itemref').map((r) => manifeste[r.getAttribute('idref')]).filter((m) => m && /html|xml/.test(m.type)).map((m) => m.href);

  // Table des matières : fichier → titre (premier titre rencontré pour ce fichier)
  const tdm = new Map();
  let debutDeclare = null; // fichier où l'éditeur dit que le texte commence
  try {
    if (navHref) {
      const nav = xhtml(await lire(navHref));
      const navs = enfants(nav, 'nav');
      const toc = navs.find((n) => /toc/.test(n.getAttribute('epub:type') || n.getAttribute('type') || '')) || navs[0];
      const reperes = navs.find((n) => /landmarks/.test(n.getAttribute('epub:type') || ''));
      const corps = reperes && enfants(reperes, 'a').find((a) => /bodymatter/.test(a.getAttribute('epub:type') || ''));
      if (corps && corps.getAttribute('href')) debutDeclare = chemin(navHref, sansAncre(corps.getAttribute('href')));
      if (toc) for (const a of enfants(toc, 'a')) {
        const h = a.getAttribute('href');
        if (h) { const f = chemin(navHref, sansAncre(h)); if (!tdm.has(f)) tdm.set(f, a.textContent.replace(/\s+/g, ' ').trim()); }
      }
    } else if (ncxId && manifeste[ncxId]) {
      const ncxPath = manifeste[ncxId].href;
      const ncx = xml(await lire(ncxPath));
      for (const np of enfants(ncx, 'navPoint')) {
        const c = premier(np, 'content'), t = premier(np, 'text');
        if (c && t) { const f = chemin(ncxPath, sansAncre(c.getAttribute('src'))); if (!tdm.has(f)) tdm.set(f, t.textContent.trim()); }
      }
    }
  } catch { /* table des matières facultative */ }

  let css = '';
  for (const m of Object.values(manifeste)) if (/css/.test(m.type)) { try { css += await lire(m.href) + '\n'; } catch { /* style facultatif */ } }
  const regles = classesDeStyle(css);

  // Couverture : déclarée dans l'EPUB, sinon l'image d'une première page sans texte
  const estImage = (m) => m && /^image\//.test(m.type) && zip.file(m.href);
  const tous = Object.values(manifeste);
  const metaCouv = enfants(opf, 'meta').find((m) => m.getAttribute('name') === 'cover');
  const decl = [tous.find((m) => /\bcover-image\b/.test(m.prop)), metaCouv && manifeste[metaCouv.getAttribute('content')],
    tous.find((m) => /image/.test(m.type) && /cover|couv|portada/i.test(m.id + ' ' + m.href.split('/').pop()))].find(estImage);
  let couverture = decl ? decl.href : null;

  const chapitres = [];
  let n = 0;
  let enAttente = []; // images de pages sans texte : placées au début du texte qui suit
  for (const [rang, href] of ordre.entries()) {
    if (href === navHref) continue;
    let ex;
    try { ex = extraire(xhtml(await lire(href)), regles); } catch { continue; }
    let images = [];
    try { images = ex.images.map((i) => ({ ...i, src: chemin(href, i.src) })).filter((i) => zip.file(i.src)); } catch { /* adresse d'image invalide */ }
    const avecTexte = /[\p{L}\p{N}]/u.test(ex.texte);
    if (!couverture && rang === 0 && !avecTexte && images.length) couverture = images[0].src;
    if (rang < 2) images = images.filter((i) => i.src !== couverture); // la page de couverture n'est pas une illustration
    if (!avecTexte) { enAttente.push(...images.map((i) => ({ ...i, pos: 0 }))); continue; }
    n++;
    images = [...enAttente, ...images];
    enAttente = [];
    const titre = tdm.get(href) || ex.texte.split('\n')[0].slice(0, 80) || `Partie ${n}`;
    if (!tdm.has(href) && chapitres.length) { // fichier sans entrée de sommaire : rattaché au chapitre précédent
      const c = chapitres[chapitres.length - 1], d = c.n;
      c.texte += '\n' + ex.texte;
      c.styles.push(...ex.styles.map(([a, b, f]) => [a + d, b + d, f]));
      c.images.push(...images.map((i) => ({ ...i, pos: i.pos + d })));
      c.n += ex.n;
      continue;
    }
    chapitres.push({ titre, texte: ex.texte, styles: ex.styles, images, n: ex.n, horsSommaire: tdm.size > 0 && !tdm.has(href), declare: href === debutDeclare });
  }
  if (!chapitres.length) throw new Error('EPUB sans texte lisible');
  const dernier = chapitres[chapitres.length - 1];
  dernier.images.push(...enAttente.map((i) => ({ ...i, pos: dernier.n })));

  // Fichiers des images utilisées
  const types = new Map(tous.map((m) => [m.href, m.type]));
  const fichiers = new Map();
  for (const src of new Set([couverture, ...chapitres.flatMap((c) => c.images.map((i) => i.src))])) {
    if (src) fichiers.set(src, { octets: await zip.file(src).async('uint8array'), type: types.get(src) || '' });
  }
  return { titre: meta('title') || 'Sans titre', auteur: meta('creator'), langueDeclaree: meta('language').slice(0, 2).toLowerCase(), chapitres, couverture, fichiers };
}
