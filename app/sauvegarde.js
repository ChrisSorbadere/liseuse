// Liseuse — sauvegarde de la bibliothèque (documents, positions, réglages) dans un fichier,
// et restauration. Protège la bibliothèque si l'appli doit un jour être réinstallée.
import * as biblio from './lib/biblio.js';
import { DATA_IMAGE } from './images.js';
import { natif, plugin, pluginDispo } from './maj.js';

const FORMAT = 'liseuse-sauvegarde';
const MAX_IMAGES = 20e6; // au-delà, les illustrations ne sont pas sauvegardées (fichier trop lourd pour le téléphone)

export async function fabriquer(Lecteur) {
  const { metas, contenus } = await biblio.toutLire();
  const documents = [];
  let poids = 0, sansImages = 0;
  for (const meta of metas) {
    const contenu = contenus.find((c) => c.id === meta.id);
    if (!contenu) continue;
    let position = meta.position || 0;
    // la position la plus récente de la voix est gardée par le lecteur natif
    if (meta.posSource !== 'lecture') {
      try { const p = await Lecteur.position({ docId: meta.id }); if (p && p.index >= 0) position = p.index; } catch { /* sans lecteur natif */ }
    }
    let fichiers = await biblio.lireImages(meta.id);
    const p = Object.values(fichiers).reduce((s, f) => s + f.src.length, 0);
    let format = meta.format;
    if (poids + p > MAX_IMAGES) { fichiers = {}; format = 1; sansImages++; } else poids += p;
    documents.push({ meta: { ...meta, position, posSource: 'lecture', format }, contenu, fichiers });
  }
  const reglages = {};
  for (const cle of ['vitesse', 'lecture-reglages']) { const v = localStorage.getItem(cle); if (v !== null) reglages[cle] = v; }
  return { format: FORMAT, v: 1, date: new Date().toISOString(), documents, reglages, sansImages };
}

export function nomFichier() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `Liseuse-sauvegarde-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}.json`;
}

// Enregistre le fichier : partage Android (Drive, Téléchargements, e-mail…) ou téléchargement dans un navigateur.
export async function livrer(nom, texte) {
  if (natif() && pluginDispo('Filesystem') && pluginDispo('Share')) {
    const r = await plugin('Filesystem').writeFile({ path: nom, data: texte, directory: 'CACHE', encoding: 'utf8' });
    try {
      await plugin('Share').share({ title: 'Sauvegarde Liseuse', text: 'Sauvegarde de la bibliothèque Liseuse', files: [r.uri], dialogTitle: 'Enregistrer la sauvegarde' });
    } catch (e) {
      // Android répond souvent « Share canceled » même quand le fichier a bien été enregistré
      if (/cancel/i.test(String((e && e.message) || e))) return 'incertain';
      throw e;
    }
    return 'partage';
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([texte], { type: 'application/json' }));
  a.download = nom;
  document.body.append(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  return 'telecharge';
}

function stylesValides(styles) {
  const res = {};
  for (const [i, l] of Object.entries(styles && typeof styles === 'object' ? styles : {})) {
    if (Array.isArray(l)) res[i] = l.filter((r) => Array.isArray(r) && r.length === 3 && r.every(Number.isInteger));
  }
  return res;
}

// Vérifie la sauvegarde, puis ajoute les documents absents et met à jour la position des autres
// si la sauvegarde est plus avancée. Renvoie { ajoutes, majs }.
export async function restaurer(texte) {
  let o;
  try { o = JSON.parse(texte); } catch { throw new Error('Ce fichier n’est pas une sauvegarde Liseuse.'); }
  if (!o || o.format !== FORMAT || !Array.isArray(o.documents)) throw new Error('Ce fichier n’est pas une sauvegarde Liseuse.');
  const valide = (d) => d && d.meta && d.contenu && typeof d.meta.id === 'string' && d.meta.id === d.contenu.id
    && typeof d.meta.titre === 'string' && Array.isArray(d.contenu.phrases) && d.contenu.phrases.every((p) => typeof p === 'string')
    && Array.isArray(d.contenu.chapitres) && d.contenu.chapitres.every((c) => c && typeof c.titre === 'string' && Number.isInteger(c.debut));
  const docs = o.documents.filter(valide);
  if (!docs.length && o.documents.length) throw new Error('Sauvegarde abîmée : aucun document lisible.');
  const presents = new Map((await biblio.lister()).map((m) => [m.id, m]));
  let ajoutes = 0, majs = 0;
  for (const d of docs) {
    const meta = {
      id: d.meta.id, titre: d.meta.titre, auteur: String(d.meta.auteur || ''), type: d.meta.type === 'pdf' ? 'pdf' : 'epub',
      langue: d.meta.langue === 'es' ? 'es' : 'fr', total: d.contenu.phrases.length, chapitres: d.contenu.chapitres.length,
      position: Math.max(0, Math.min(Number(d.meta.position) || 0, d.contenu.phrases.length)), fini: !!d.meta.fini,
      ajoute: Number(d.meta.ajoute) || Date.now(), ouvert: Number(d.meta.ouvert) || Date.now(),
      mode: d.meta.mode === 'lecture' ? 'lecture' : 'ecoute', posSource: 'lecture',
      depart: Math.max(0, Math.min(Number(d.meta.depart) || 0, d.contenu.phrases.length - 1)), format: d.meta.format === 2 ? 2 : 1,
      couverture: DATA_IMAGE.test(d.meta.couverture || '') ? d.meta.couverture : '',
      taille: Number(d.meta.taille) || 0, nomFichier: String(d.meta.nomFichier || ''),
    };
    const contenu = {
      id: d.contenu.id, phrases: d.contenu.phrases, chapitres: d.contenu.chapitres.map((c) => ({ titre: c.titre, debut: c.debut })),
      paragraphes: Array.isArray(d.contenu.paragraphes) && d.contenu.paragraphes.every(Number.isInteger) ? d.contenu.paragraphes : null,
      styles: stylesValides(d.contenu.styles),
      images: (Array.isArray(d.contenu.images) ? d.contenu.images : []).filter((i) => i && Number.isInteger(i.chapitre) && Number.isInteger(i.avant) && typeof i.src === 'string')
        .map((i) => ({ chapitre: i.chapitre, avant: i.avant, src: i.src, alt: String(i.alt || '') })),
    };
    const fichiers = {};
    for (const [k, f] of Object.entries(d.fichiers || {})) if (f && DATA_IMAGE.test(f.src || '') && f.l > 0 && f.h > 0) fichiers[k] = { src: f.src, l: Number(f.l), h: Number(f.h) };
    const ici = presents.get(meta.id);
    if (!ici) { await biblio.ecrire(meta, contenu, fichiers); ajoutes++; }
    else if (meta.position > (ici.position || 0)) { await biblio.majMeta(meta.id, { position: meta.position, fini: meta.fini, posSource: 'lecture' }); majs++; }
  }
  if (o.reglages && typeof o.reglages === 'object') {
    for (const cle of ['vitesse', 'lecture-reglages']) {
      if (typeof o.reglages[cle] === 'string' && localStorage.getItem(cle) === null) localStorage.setItem(cle, o.reglages[cle]);
    }
  }
  return { ajoutes, majs };
}
