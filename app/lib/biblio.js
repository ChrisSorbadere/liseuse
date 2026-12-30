// Bibliothèque sur le téléphone (IndexedDB) : documents (phrases, chapitres) et position de lecture.
const NOM = 'liseuse', VERSION = 1;
let dbP = null;

function db() {
  if (!dbP) dbP = new Promise((ok, ko) => {
    const r = indexedDB.open(NOM, VERSION);
    r.onupgradeneeded = () => {
      const d = r.result;
      if (!d.objectStoreNames.contains('meta')) d.createObjectStore('meta', { keyPath: 'id' });
      if (!d.objectStoreNames.contains('contenu')) d.createObjectStore('contenu', { keyPath: 'id' });
    };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => ko(r.error);
  });
  return dbP;
}
function tx(stores, mode, fn) {
  return db().then((d) => new Promise((ok, ko) => {
    const t = d.transaction(stores, mode);
    const res = fn(t);
    t.oncomplete = () => ok(res && 'result' in res ? res.result : res);
    t.onerror = () => ko(t.error);
    t.onabort = () => ko(t.error || new Error('Stockage plein ou refusé'));
  }));
}

export function idPour(nom, taille) {
  let h = 2166136261;
  for (const c of `${nom}|${taille}`) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  return 'd' + (h >>> 0).toString(36);
}

// Version du contenu enregistré : 2 = couverture, images, italique et gras.
export const FORMAT = 2;
const contenuDe = (id, doc) => ({ id, phrases: doc.phrases, chapitres: doc.chapitres, paragraphes: doc.paragraphes || null, styles: doc.styles || {}, images: doc.images || [] });
const cleImages = (id) => id + ':images'; // rangées à part : lues seulement par le mode Lire

export async function ajouter(id, doc, extra = {}, fichiers = {}) {
  const meta = {
    id, titre: doc.titre, auteur: doc.auteur, type: doc.type, langue: doc.langue,
    total: doc.phrases.length, chapitres: doc.chapitres.length, position: doc.depart || 0, depart: doc.depart || 0, fini: false, format: FORMAT,
    ajoute: Date.now(), ouvert: Date.now(), ...extra,
  };
  await tx(['meta', 'contenu'], 'readwrite', (t) => {
    t.objectStore('meta').put(meta);
    t.objectStore('contenu').put(contenuDe(id, doc));
    t.objectStore('contenu').put({ id: cleImages(id), fichiers });
  });
  return meta;
}

export function lister() {
  return tx(['meta'], 'readonly', (t) => t.objectStore('meta').getAll())
    .then((l) => l.sort((a, b) => b.ouvert - a.ouvert));
}

export async function ouvrir(id) {
  const [meta, contenu] = await Promise.all([
    tx(['meta'], 'readonly', (t) => t.objectStore('meta').get(id)),
    tx(['contenu'], 'readonly', (t) => t.objectStore('contenu').get(id)),
  ]);
  if (!meta || !contenu) return null;
  return { ...meta, phrases: contenu.phrases, chapitres: contenu.chapitres, paragraphes: contenu.paragraphes || null, styles: contenu.styles || {}, images: contenu.images || [] };
}

export function lireImages(id) {
  return tx(['contenu'], 'readonly', (t) => t.objectStore('contenu').get(cleImages(id))).then((r) => (r && r.fichiers) || {});
}

// Document ajouté avec une ancienne version : nouveau contenu, même place dans le livre.
export async function enrichir(id, doc, champs, fichiers = {}) {
  const meta = await tx(['meta'], 'readonly', (t) => t.objectStore('meta').get(id));
  await tx(['meta', 'contenu'], 'readwrite', (t) => {
    t.objectStore('meta').put({ ...meta, ...champs, total: doc.phrases.length, chapitres: doc.chapitres.length, format: FORMAT });
    t.objectStore('contenu').put(contenuDe(id, doc));
    t.objectStore('contenu').put({ id: cleImages(id), fichiers });
  });
}

export async function majMeta(id, champs) {
  const meta = await tx(['meta'], 'readonly', (t) => t.objectStore('meta').get(id));
  if (!meta) return null;
  Object.assign(meta, champs);
  await tx(['meta'], 'readwrite', (t) => t.objectStore('meta').put(meta));
  return meta;
}

export function supprimer(id) {
  return tx(['meta', 'contenu'], 'readwrite', (t) => { t.objectStore('meta').delete(id); t.objectStore('contenu').delete(id); t.objectStore('contenu').delete(cleImages(id)); });
}

// Sauvegarde : tout lire d'un coup, et réécrire un document tel quel.
export async function toutLire() {
  const [metas, contenus] = await Promise.all([
    tx(['meta'], 'readonly', (t) => t.objectStore('meta').getAll()),
    tx(['contenu'], 'readonly', (t) => t.objectStore('contenu').getAll()),
  ]);
  return { metas, contenus };
}

export function ecrire(meta, contenu, fichiers = {}) {
  return tx(['meta', 'contenu'], 'readwrite', (t) => { t.objectStore('meta').put(meta); t.objectStore('contenu').put(contenu); t.objectStore('contenu').put({ id: cleImages(meta.id), fichiers }); });
}
