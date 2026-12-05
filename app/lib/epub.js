// Lit un EPUB (2 ou 3) : métadonnées, ordre de lecture, table des matières, texte de chaque chapitre.
const BLOCS = new Set(['p', 'div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'li', 'blockquote', 'section', 'article', 'tr', 'dt', 'dd', 'pre', 'figcaption', 'header', 'footer', 'aside']);
const IGNORE = new Set(['script', 'style', 'head', 'title', 'svg', 'math', 'rt', 'rp']);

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

function texteDe(node, acc) {
  for (const c of node.childNodes) {
    if (c.nodeType === 3) acc.push(c.nodeValue);
    else if (c.nodeType === 1) {
      const n = nom(c);
      if (IGNORE.has(n)) continue;
      if (n === 'br') { acc.push('\n'); continue; }
      const bloc = BLOCS.has(n);
      if (bloc) acc.push('\n');
      texteDe(c, acc);
      if (bloc) acc.push('\n');
    }
  }
  return acc;
}

export function htmlEnTexte(doc) {
  const body = premier(doc, 'body') || doc.documentElement || doc;
  return texteDe(body, []).join('')
    .replace(/[ \t ]+/g, ' ')
    .split('\n').map((l) => l.trim()).filter(Boolean).join('\n');
}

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
    manifeste[it.getAttribute('id')] = { href, type: it.getAttribute('media-type') || '' };
    if ((it.getAttribute('properties') || '').split(/\s+/).includes('nav')) navHref = href;
  }
  const spine = premier(opf, 'spine');
  const ncxId = spine && spine.getAttribute('toc');
  const ordre = enfants(opf, 'itemref').map((r) => manifeste[r.getAttribute('idref')]).filter((m) => m && /html|xml/.test(m.type)).map((m) => m.href);

  // Table des matières : fichier → titre (premier titre rencontré pour ce fichier)
  const tdm = new Map();
  try {
    if (navHref) {
      const nav = xhtml(await lire(navHref));
      const navs = enfants(nav, 'nav');
      const toc = navs.find((n) => /toc/.test(n.getAttribute('epub:type') || n.getAttribute('type') || '')) || navs[0];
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

  const chapitres = [];
  let n = 0;
  for (const href of ordre) {
    if (href === navHref) continue;
    let texte = '';
    try { texte = htmlEnTexte(xhtml(await lire(href))); } catch { continue; }
    if (!/[\p{L}\p{N}]/u.test(texte)) continue;
    n++;
    const titre = tdm.get(href) || texte.split('\n')[0].slice(0, 80) || `Partie ${n}`;
    if (!tdm.has(href) && chapitres.length) { chapitres[chapitres.length - 1].texte += '\n' + texte; continue; } // fichier sans entrée de sommaire : rattaché au chapitre précédent
    chapitres.push({ titre, texte });
  }
  if (!chapitres.length) throw new Error('EPUB sans texte lisible');
  return { titre: meta('title') || 'Sans titre', auteur: meta('creator'), langueDeclaree: meta('language').slice(0, 2).toLowerCase(), chapitres };
}
