// Liseuse — interface : bibliothèque, lecteur, sommaire, réglages.
import { lireEpub } from './lib/epub.js';
import { lirePdf } from './lib/pdf.js';
import { construireDocument, chapitreDe, avancement, memeEndroit, memeTitre, memeTexte } from './lib/document.js';
import * as biblio from './lib/biblio.js';
import { secondesRestantes, duree, mesurer, oublierMesure } from './lib/duree.js';
import { preparerImages, vignettePdf } from './images.js';
import { obtenirLecteur } from './lib/lecteur.js';
import { creerLecture } from './lecture.js';
import { creerMaj } from './maj.js';
import * as sauvegarde from './sauvegarde.js';
import { ICONES, poserIcone } from './icones.js';
import { romain, compteur, onde, cadran } from './studio.js';

const VERSION = '0.7.3'; // à changer avec app/version.json et package.json
const $ = (id) => document.getElementById(id);
const Lecteur = obtenirLecteur();

let doc = null;          // document ouvert (avec phrases)
let index = 0;           // phrase en cours
let enLecture = false;
let vue = 'accueil';
let sauvegardeEnAttente = null;

// ---------- Outils d'affichage ----------
function messageCourt(texte, erreur = false) {
  const m = $('message');
  m.textContent = texte;
  m.className = 'message' + (erreur ? ' erreur' : '');
  m.hidden = false;
  clearTimeout(messageCourt.t);
  messageCourt.t = setTimeout(() => { m.hidden = true; }, erreur ? 7000 : 3500);
}
function attente(texte) {
  $('attente').hidden = !texte;
  if (texte) $('attenteTexte').textContent = texte;
}
function pourcent(meta) {
  if (meta.fini) return 100;
  return Math.round(avancement(meta.position, meta.total, meta.depart) * 100);
}
function reste(d, position, mode) {
  const s = secondesRestantes(d.phrases, position, { langue: d.langue, vitesse: vitesse(), mode });
  return s > 0 ? `reste ${duree(s)}` : 'terminé';
}
// Couverture du livre ; sans image, une couverture simple avec l'initiale du titre.
function poserCouverture(el, d) {
  el.textContent = '';
  if (d.couverture) {
    const im = document.createElement('img');
    im.src = d.couverture; im.alt = '';
    el.append(im);
  } else el.textContent = (d.titre.match(/[\p{L}\p{N}]/u) || ['?'])[0].toUpperCase();
  el.classList.toggle('sans-image', !d.couverture);
}
function vitesse() { return Number(localStorage.getItem('vitesse') || 1); }
function fmtVitesse(v) { return v.toFixed(1).replace('.', ',') + '×'; }
const langTag = (l) => (l === 'es' ? 'es-ES' : 'fr-FR');
const VOIX = { fr: 'Siwis', es: 'Davefx' }; // voix SherpaTTS conseillées

// Hauteur réelle de la barre du haut (elle grandit si le texte du téléphone est agrandi)
function mesurerBarre() {
  const h = document.querySelector('.barre').getBoundingClientRect().height;
  if (h) document.documentElement.style.setProperty('--h-barre', h + 'px');
}
window.addEventListener('resize', mesurerBarre);

function afficherVue(nom) {
  vue = nom;
  if (nom !== 'lire' && lecture.ouvert) lecture.fermer();
  $('vAccueil').hidden = nom !== 'accueil';
  $('vLecteur').hidden = nom !== 'lecteur';
  $('vReglages').hidden = nom !== 'reglages';
  $('retour').hidden = nom === 'accueil';
  $('reglages').hidden = nom !== 'accueil';
  $('bSommaire').hidden = nom !== 'lecteur';
  $('logo').hidden = nom !== 'accueil';
  $('titreBarre').hidden = nom === 'accueil';
  document.querySelector('.barre').classList.toggle('mono', nom === 'lecteur');
  $('titreBarre').textContent = nom === 'lecteur' && doc ? doc.titre : nom === 'reglages' ? 'Réglages' : 'Liseuse';
  mesurerBarre();
  if (nom === 'accueil') rafraichirAccueil();
  if (nom === 'reglages') rafraichirReglages();
  window.scrollTo(0, 0);
}

// ---------- Accueil ----------
async function rafraichirAccueil() {
  const docs = await biblio.lister();
  const liste = $('liste');
  liste.textContent = '';
  $('vide').hidden = docs.length > 0;
  // « mode » est enregistré à la première ouverture : un livre ouvert compte, même s'il est encore à son début
  const dernier = docs.find((d) => !d.fini && (d.mode || (d.position > 0 && d.position !== (d.depart || 0)))) || null;
  $('reprendre').hidden = !dernier;
  $('titreListe').textContent = docs.length ? `Bibliothèque — ${docs.length}` : 'Bibliothèque';
  if (dernier) {
    const m = dernier.mode === 'lecture' ? 'lecture' : 'ecoute';
    poserCouverture($('rCouv'), dernier);
    $('rTitre').textContent = dernier.titre;
    $('rAuteur').textContent = [dernier.auteur, `voix ${VOIX[dernier.langue] || VOIX.fr}`].filter(Boolean).join(' · ');
    $('rPc').textContent = `${pourcent(dernier)} %`;
    $('rTotal').textContent = '';
    poserIcone($('rBouton'), m === 'lecture' ? 'lire' : 'play', m === 'lecture' ? 'Lire' : 'Écouter');
    poserIcone($('rAutre'), m === 'lecture' ? 'ecoute' : 'lire', m === 'lecture' ? 'Écouter' : 'Lire');
    $('rBouton').setAttribute('aria-label', m === 'lecture' ? 'Lire la suite' : 'Écouter la suite');
    $('rAutre').setAttribute('aria-label', m === 'lecture' ? 'Écouter ce document' : 'Lire ce document');
    $('rBouton').onclick = () => ouvrirDocument(dernier.id, true, m);
    $('rAutre').onclick = () => ouvrirDocument(dernier.id, false, m === 'lecture' ? 'ecoute' : 'lecture');
    $('rChapitre').textContent = '';
    biblio.ouvrir(dernier.id).then((d) => {
      if (!d || $('rTitre').textContent !== d.titre) return;
      const c = chapitreDe(d, Math.min(d.position, d.phrases.length - 1));
      $('rChapitre').textContent = d.chapitres.length > 1 ? `Ch. ${romain(c + 1)} / ${romain(d.chapitres.length)}` : '';
      onde($('rOnde'), d.phrases, d.id + ':48', 48).avancer(avancement(d.position, d.phrases.length, d.depart));
      $('rTotal').textContent = reste(d, d.position, m);
    }).catch(() => { /* carte sans onde */ });
  }
  for (const d of docs) {
    const li = document.createElement('li');
    li.className = 'doc';
    const ouvrir = document.createElement('button');
    ouvrir.className = 'ouvrir';
    const tuile = document.createElement('span'); tuile.className = 'couv'; tuile.setAttribute('aria-hidden', 'true'); poserCouverture(tuile, d);
    const corps = document.createElement('span'); corps.className = 'd-corps';
    const t = document.createElement('span'); t.className = 'd-titre'; t.textContent = d.titre;
    const s = document.createElement('span'); s.className = 'd-sous';
    s.textContent = [d.fini ? 'terminé' : pourcent(d) + ' %', d.mode === 'lecture' ? 'lire' : 'écoute', d.langue.toUpperCase(), d.auteur || (d.type === 'pdf' ? 'PDF' : 'EPUB')].join(' · ');
    const jauge = document.createElement('span'); jauge.className = 'mini';
    const j = document.createElement('i'); j.style.width = (d.fini ? 100 : pourcent(d)) + '%'; jauge.append(j);
    corps.append(t, s, jauge);
    ouvrir.append(tuile, corps);
    ouvrir.onclick = () => ouvrirDocument(d.id, false);
    const suppr = document.createElement('button');
    suppr.className = 'suppr';
    suppr.setAttribute('aria-label', 'Supprimer ' + d.titre);
    suppr.innerHTML = ICONES.fermer;
    suppr.onclick = async () => {
      if (!suppr.classList.contains('confirmer')) {
        suppr.classList.add('confirmer'); suppr.textContent = 'Supprimer ?';
        setTimeout(() => { suppr.classList.remove('confirmer'); suppr.innerHTML = ICONES.fermer; }, 4000);
        return;
      }
      if (doc && doc.id === d.id) { await Lecteur.stop(); doc = null; }
      await biblio.supprimer(d.id);
      rafraichirAccueil();
    };
    li.append(ouvrir, suppr);
    liste.append(li);
  }
}

// ---------- Ajout d'un fichier ----------
let pdfjs = null;
async function chargerPdfjs() {
  if (!pdfjs) {
    pdfjs = await import('./vendor/pdfjs/pdf.min.mjs');
    pdfjs.GlobalWorkerOptions.workerSrc = new URL('./vendor/pdfjs/pdf.worker.min.mjs', location.href).href;
  }
  return pdfjs;
}

function typeDe(fichier) {
  const nom = fichier.name || '';
  if (/\.epub$/i.test(nom) || fichier.type === 'application/epub+zip') return 'epub';
  if (/\.pdf$/i.test(nom) || fichier.type === 'application/pdf') return 'pdf';
  return null;
}

// Ajoute un fichier à la bibliothèque. Renvoie { etat: 'ajoute' | 'enrichi' | 'deja' | 'erreur', id, message }.
// Un document ajouté par une ancienne version est complété (couverture, images, italique) sans perdre la place.
async function ajouterFichier(fichier) {
  const nom = fichier.name || 'document';
  const type = typeDe(fichier);
  if (!type) return { etat: 'erreur', message: `${nom} : format non pris en charge (PDF ou EPUB seulement)` };
  const id = biblio.idPour(nom, fichier.size);
  const docs = await biblio.lister();
  let ici = docs.find((d) => d.id === id);
  if (ici && ici.format >= biblio.FORMAT) return { etat: 'deja', id };
  try {
    const buf = await fichier.arrayBuffer();
    const lu = type === 'epub'
      ? await lireEpub(buf, { JSZip: window.JSZip, DOMParser })
      : await lirePdf(buf, await chargerPdfjs(), vignettePdf);
    const d = construireDocument(lu, { nomFichier: nom, type });
    if (!d.phrases.length) throw new Error('aucun texte lisible');
    if (!ici) { // même livre, mais fichier renommé ou un peu différent
      for (const m of docs.filter((m) => memeTitre(m, d))) {
        const a = await biblio.ouvrir(m.id);
        if (a && memeTexte(a.phrases, d.phrases)) { ici = m; break; }
      }
      if (ici && ici.format >= biblio.FORMAT) return { etat: 'deja', id: ici.id };
    }
    const im = type === 'epub' ? await preparerImages(lu, d) : { couverture: lu.couverture, fichiers: {} };
    if (ici) { await enrichir(ici, d, im); return { etat: 'enrichi', id: ici.id, doc: d }; }
    await biblio.ajouter(id, d, { taille: fichier.size, nomFichier: nom, couverture: im.couverture }, im.fichiers);
    return { etat: 'ajoute', id, doc: d };
  } catch (e) {
    return { etat: 'erreur', message: `${nom} : ${e.message || 'illisible'}` };
  }
}

// Dernière position connue : celle du lecteur natif, sauf si le dernier déplacement vient du mode Lire.
async function placeDe(m) {
  if (m.posSource !== 'lecture') { try { const p = await Lecteur.position({ docId: m.id }); if (p && p.index >= 0) return p.index; } catch { } }
  return m.position || 0;
}

// Réunit les livres présents en double : on garde la version la plus complète, à la place la plus avancée.
async function reunirDoublons() {
  const docs = (await biblio.lister()).sort((a, b) => (b.format || 1) - (a.format || 1) || !!b.couverture - !!a.couverture);
  const reunis = [];
  for (let i = 0; i < docs.length; i++) {
    for (let j = docs.length - 1; j > i; j--) {
      if (!memeTitre(docs[i], docs[j])) continue;
      const [garde, double] = await Promise.all([biblio.ouvrir(docs[i].id), biblio.ouvrir(docs[j].id)]);
      if (!garde || !double || !memeTexte(garde.phrases, double.phrases)) continue;
      const etat = await Lecteur.state().catch(() => ({}));
      if (etat.docId === garde.id || etat.docId === double.id) {
        if (etat.playing) continue; // en cours d'écoute : au prochain démarrage
        await Lecteur.stop();
      }
      const p1 = await placeDe(garde), p2 = memeEndroit(double.phrases, await placeDe(double), garde.phrases);
      const fini = !!(garde.fini || double.fini);
      const champs = { position: fini ? garde.phrases.length : Math.max(p1, p2), fini, posSource: 'lecture', ouvert: Math.max(garde.ouvert, double.ouvert), mode: (p2 > p1 ? double : garde).mode || 'ecoute' };
      await biblio.majMeta(garde.id, champs);
      await biblio.supprimer(double.id);
      docs.splice(j, 1);
      reunis.push(garde.titre);
    }
  }
  if (!reunis.length) return;
  if (vue === 'accueil') rafraichirAccueil();
  messageCourt(reunis.length === 1 ? `Doublon réuni : ${reunis[0]}. Ta place est conservée.` : `${reunis.length} doublons réunis. Tes places sont conservées.`);
}

async function enrichir(ici, d, im) {
  const ancien = await biblio.ouvrir(ici.id);
  let pos = await placeDe(ici);
  const pareil = ancien && ancien.phrases.length === d.phrases.length && ancien.phrases.every((p, i) => p === d.phrases[i]);
  if (!pareil) { // texte découpé autrement : on retrouve le même endroit
    pos = ancien ? memeEndroit(ancien.phrases, pos, d.phrases) : 0;
    const etat = await Lecteur.state().catch(() => ({}));
    if (etat.docId === ici.id) await Lecteur.stop();
  }
  if (!pos && !ici.fini) pos = d.depart;
  await biblio.enrichir(ici.id, d, { depart: d.depart, couverture: im.couverture, position: ici.fini ? d.phrases.length : pos, posSource: 'lecture' }, im.fichiers);
}

// Un fichier : on l'ouvre. Plusieurs : on reste sur la bibliothèque et on affiche un bilan.
async function importer(fichiers) {
  fichiers = [...fichiers];
  if (!fichiers.length) return;
  if (fichiers.length === 1) {
    attente(`Lecture de « ${fichiers[0].name || 'document'} »…`);
    const r = await ajouterFichier(fichiers[0]);
    attente(null);
    if (r.etat === 'erreur') { messageCourt(r.message, true); return; }
    messageCourt(r.etat === 'deja' ? 'Ce document est déjà dans ta bibliothèque.'
      : r.etat === 'enrichi' ? `Complété : ${r.doc.titre}. Ta place est conservée.`
      : `Ajouté : ${r.doc.titre} (${r.doc.langue === 'es' ? 'espagnol' : 'français'})`);
    ouvrirDocument(r.id, false);
    return;
  }
  const bilan = { ajoute: 0, enrichi: 0, deja: 0, erreur: [] };
  for (let i = 0; i < fichiers.length; i++) {
    attente(`Ajout ${i + 1} / ${fichiers.length} : « ${fichiers[i].name || 'document'} »…`);
    const r = await ajouterFichier(fichiers[i]);
    if (r.etat === 'erreur') bilan.erreur.push(r.message); else bilan[r.etat]++;
  }
  attente(null);
  const morceaux = [];
  if (bilan.ajoute) morceaux.push(`${bilan.ajoute} ajouté${bilan.ajoute > 1 ? 's' : ''}`);
  if (bilan.enrichi) morceaux.push(`${bilan.enrichi} complété${bilan.enrichi > 1 ? 's' : ''}`);
  if (bilan.deja) morceaux.push(`${bilan.deja} déjà présent${bilan.deja > 1 ? 's' : ''}`);
  if (bilan.erreur.length) morceaux.push(`${bilan.erreur.length} illisible${bilan.erreur.length > 1 ? 's' : ''}`);
  messageCourt(morceaux.join(' · ') + (bilan.erreur.length ? ' — ' + bilan.erreur.join(' ; ') : ''), bilan.erreur.length > 0);
  afficherVue('accueil');
}

// ---------- Lecteur ----------
// mode : 'ecoute' (voix) ou 'lecture' (texte) ; par défaut, le dernier mode utilisé pour ce document.
async function ouvrirDocument(id, lancer, mode) {
  const d = await biblio.ouvrir(id);
  if (!d) { messageCourt('Document introuvable.', true); return; }
  doc = d;
  mode = mode || (d.mode === 'lecture' ? 'lecture' : 'ecoute');
  let pos = d.position || 0;
  // La position du lecteur natif fait foi, sauf si le dernier déplacement vient du mode Lire.
  if (d.posSource !== 'lecture') {
    try { const p = await Lecteur.position({ docId: id }); if (p && p.index >= 0) pos = p.index; } catch { }
  }
  if (pos >= d.phrases.length) pos = d.depart || 0; // terminé : on repart du début du texte
  index = pos;
  const etat = await Lecteur.state().catch(() => ({}));
  enLecture = !!(etat.playing && etat.docId === id);
  if (enLecture && etat.index >= 0) index = etat.index;
  const champs = { ouvert: Date.now(), mode };
  if (!enLecture && index < (d.depart || 0)) { // resté dans la biographie, la citation… : on reprend au vrai début
    index = d.depart;
    champs.posSource = 'lecture';
    if (etat.docId === id) await Lecteur.seek({ index });
  }
  await biblio.majMeta(id, { ...champs, position: index });
  doc.mode = mode;
  if (mode === 'lecture') { await ouvrirLire(); return; }
  afficherVue('lecteur');
  afficherLecture();
  if (lancer && !enLecture) lire();
}

async function ouvrirLire() {
  const d = doc;
  const imgs = d.images.length ? await biblio.lireImages(d.id).catch(() => ({})) : {};
  if (doc !== d) return;
  afficherVue('lire');
  lecture.ouvrir(doc, index, { lecture: enLecture, index }, imgs);
}

// Passage d'un mode à l'autre, à la même phrase.
async function basculer(mode) {
  if (!doc || mode === (vue === 'lire' ? 'lecture' : 'ecoute')) return;
  doc.mode = mode;
  biblio.majMeta(doc.id, { mode });
  if (mode === 'lecture') { ouvrirLire(); return; }
  if (!enLecture) {
    index = lecture.index;
    afficherVue('lecteur');
    await allerA(index, false, 'lecture'); // la voix n'a pas encore lu : la position reste celle du texte
  } else afficherVue('lecteur');
  afficherLecture();
}

function afficherLecture() {
  if (!doc) return;
  const total = doc.phrases.length;
  const c = chapitreDe(doc, index);
  $('lChapNum').textContent = doc.chapitres.length > 1 ? `Chapitre ${romain(c + 1)}` : (doc.type === 'pdf' ? 'Document' : 'Texte');
  $('lVoix').textContent = `Voix ${doc.langue === 'es' ? 'ES' : 'FR'} · ${VOIX[doc.langue] || VOIX.fr}`;
  $('lChapitre').textContent = doc.chapitres[c] ? doc.chapitres[c].titre : '';
  const zone = $('lTexte');
  zone.textContent = '';
  const p = document.createElement('p');
  for (let i = index; i < Math.min(total, index + 8); i++) {
    const sp = document.createElement('span');
    sp.textContent = doc.phrases[i] + ' ';
    if (i === index) sp.className = 'courante';
    p.append(sp);
  }
  zone.append(p);
  zone.scrollTop = 0;
  onde($('lOnde'), doc.phrases, doc.id + ':56', 56).avancer(avancement(index, total, doc.depart));
  const pos = $('lPos');
  pos.dataset.phrase = Math.min(index + 1, total);
  pos.textContent = '';
  for (const t of [compteur(Math.min(index + 1, total)), reste(doc, index, 'ecoute'), `${Math.round(avancement(index, total, doc.depart) * 100)} %`]) {
    const sp = document.createElement('span'); sp.textContent = t; pos.append(sp);
  }
  poserIcone($('bLire'), enLecture ? 'pause' : 'play');
  $('bLire').setAttribute('aria-label', enLecture ? 'Pause' : 'Lecture');
}

// source : 'ecoute' (voix) ou 'lecture' (texte en pages), pour savoir quelle position est la plus récente.
function memoriserPosition(source = 'ecoute') {
  if (!doc) return;
  clearTimeout(sauvegardeEnAttente);
  const id = doc.id, pos = index;
  sauvegardeEnAttente = setTimeout(() => biblio.majMeta(id, { position: pos, fini: false, posSource: source }), 800);
}

async function lire() {
  if (!doc) return;
  const etat = await Lecteur.state().catch(() => ({}));
  if (etat.docId === doc.id && (etat.playing || etat.index >= 0) && etat.docId) {
    await Lecteur.toggle();
    return;
  }
  try {
    await Lecteur.start({
      sentences: doc.phrases, index, lang: langTag(doc.langue), rate: vitesse(),
      loop: false, title: doc.titre, docId: doc.id,
    });
  } catch (e) { messageCourt(e.message || 'Lecture impossible', true); }
}

async function allerA(i, lancer, source = 'ecoute') {
  if (!doc) return;
  index = Math.max(0, Math.min(i, doc.phrases.length - 1));
  afficherLecture();
  memoriserPosition(source);
  const etat = await Lecteur.state().catch(() => ({}));
  if (etat.docId === doc.id) await Lecteur.seek({ index });
  if (lancer && !enLecture) {
    if (etat.docId === doc.id) await Lecteur.toggle(); else await lire();
  }
}

function ouvrirSommaire() {
  if (!doc) return;
  const ol = $('listeSommaire');
  ol.textContent = '';
  const debut = chapitreDe(doc, doc.depart || 0);
  const actuel = chapitreDe(doc, vue === 'lire' ? lecture.index : index);
  doc.chapitres.forEach((c, i) => {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.textContent = c.titre;
    b.className = 'chapitre' + (i === actuel ? ' actuel' : '') + (i < debut ? ' avant' : '');
    b.onclick = () => {
      $('sommaire').hidden = true;
      if (vue === 'lire') { index = c.debut; lecture.allerA(c.debut); } else allerA(c.debut, true);
    };
    li.append(b);
    if (i === debut && i > 0) {
      const e = document.createElement('span');
      e.className = 'debut'; e.textContent = 'Début';
      li.append(e);
    } else if (i === actuel && i !== debut) {
      const f = document.createElement('button');
      f.className = 'fixer'; f.textContent = 'Commencer ici';
      f.onclick = async () => {
        doc.depart = c.debut;
        await biblio.majMeta(doc.id, { depart: c.debut });
        ouvrirSommaire();
        afficherLecture();
        messageCourt(`Début du livre : ${c.titre}`);
      };
      li.append(f);
    }
    ol.append(li);
  });
  $('sommaire').hidden = false;
  const a = ol.querySelector('.actuel');
  if (a) a.scrollIntoView({ block: 'center' });
}

// ---------- Réglages ----------
async function rafraichirReglages() {
  maj.infos().then((i) => { $('version').textContent = i.build ? `${i.version} · Android build ${i.build}` : i.version; }).catch(() => { $('version').textContent = VERSION; });
  try {
    const i = await Lecteur.info();
    $('iMoteur').textContent = i.engine || 'inconnu';
    $('iMoteur').className = /sherpa/i.test((i.engine || '') + (i.enginePackage || '')) ? 'ok' : 'ko';
    $('iNotif').textContent = i.notifications ? 'oui' : 'non'; $('iNotif').className = i.notifications ? 'ok' : 'ko';
    $('iBat').textContent = i.batteryFree ? 'oui' : 'non'; $('iBat').className = i.batteryFree ? 'ok' : 'ko';
  } catch { $('iMoteur').textContent = 'indisponible'; }
}

// ---------- Mise à jour (en direct, sans réinstaller l'APK) ----------
const maj = creerMaj({
  VERSION,
  message: (t, erreur) => messageCourt(t, erreur),
  // pas de redémarrage automatique pendant qu'une fenêtre est ouverte
  peutRecharger: () => $('sommaire').hidden && $('attente').hidden,
});
let majTrouvee = null;
async function rechercherMaj() {
  const etat = $('majEtat');
  $('bTelecharger').hidden = true;
  etat.className = 'aide';
  if (!navigator.onLine) { etat.textContent = 'Pas de connexion : réessaie quand tu seras en ligne.'; etat.className = 'aide ko'; return; }
  etat.textContent = 'Recherche…';
  try {
    const r = await maj.chercher();
    majTrouvee = r.type === 'aucune' ? null : r;
    if (!majTrouvee) { maj.masquerBandeau(); etat.textContent = `Liseuse est à jour (version ${VERSION}).`; return; }
    etat.className = 'aide ok';
    if (r.type === 'apk') {
      etat.textContent = `Nouvelle version Android : ${r.version} (build ${r.build}). Exporte d'abord une sauvegarde, puis installe le fichier par-dessus (ne désinstalle pas).`;
      $('bTelecharger').textContent = 'Télécharger la nouvelle version';
    } else {
      etat.textContent = `Version ${r.version} disponible : elle s'installe en quelques secondes, sans rien réinstaller.`;
      $('bTelecharger').textContent = 'Mettre à jour';
    }
    $('bTelecharger').hidden = false;
  } catch (e) {
    etat.textContent = 'Impossible de vérifier : ' + (e.message || 'pas de connexion');
    etat.className = 'aide ko';
  }
}

// ---------- Sauvegarde ----------
async function exporterBibliotheque() {
  attente('Préparation de la sauvegarde…');
  try {
    const s = await sauvegarde.fabriquer(Lecteur);
    if (!s.documents.length) { attente(null); messageCourt('Ta bibliothèque est vide : rien à sauvegarder.'); return; }
    const texte = JSON.stringify(s);
    attente(null);
    const r = await sauvegarde.livrer(sauvegarde.nomFichier(), texte);
    const n = s.documents.length;
    const note = s.sansImages ? ` Illustrations trop lourdes non incluses pour ${s.sansImages} livre${s.sansImages > 1 ? 's' : ''}.` : '';
    messageCourt(r === 'telecharge' ? `Sauvegarde téléchargée (${n} document${n > 1 ? 's' : ''}).${note}` : `Sauvegarde prête (${n} document${n > 1 ? 's' : ''}) : choisis Drive ou Fichiers pour la ranger.${note}`);
  } catch (e) {
    attente(null);
    messageCourt('Sauvegarde impossible : ' + (e.message || e), true);
  }
}
async function restaurerBibliotheque(fichier) {
  if (!fichier) return;
  attente('Restauration…');
  try {
    const r = await sauvegarde.restaurer(await fichier.text());
    attente(null);
    messageCourt(r.ajoutes || r.majs
      ? `Restauré : ${r.ajoutes} document${r.ajoutes > 1 ? 's' : ''} ajouté${r.ajoutes > 1 ? 's' : ''}${r.majs ? `, ${r.majs} position${r.majs > 1 ? 's' : ''} mise${r.majs > 1 ? 's' : ''} à jour` : ''}.`
      : 'Rien à restaurer : ta bibliothèque contient déjà tout.');
    afficherVue('accueil');
  } catch (e) {
    attente(null);
    messageCourt(e.message || 'Sauvegarde illisible', true);
  }
}

// ---------- Événements du lecteur natif ----------
Lecteur.addListener('progress', (e) => {
  if (!doc) return;
  index = e.index;
  if (enLecture && !document.hidden) mesurer(doc, index, vitesse()); else oublierMesure();
  afficherLecture();
  if (vue === 'lire') lecture.suivreAudio(e.index, enLecture);
  memoriserPosition();
});
Lecteur.addListener('state', (e) => {
  enLecture = !!e.playing;
  oublierMesure();
  afficherLecture();
  if (vue === 'lire') lecture.suivreAudio(index, enLecture);
});
Lecteur.addListener('end', async () => {
  enLecture = false;
  if (vue === 'lire') lecture.suivreAudio(-1, false);
  if (doc) { await biblio.majMeta(doc.id, { fini: true, position: doc.phrases.length }); messageCourt('Document terminé.'); }
  afficherLecture();
});
Lecteur.addListener('error', (e) => messageCourt(e.message, true));

document.addEventListener('visibilitychange', async () => {
  if (document.hidden || !doc) return;
  const etat = await Lecteur.state().catch(() => ({}));
  if (etat.docId === doc.id && etat.index >= 0 && (etat.playing || vue !== 'lire')) {
    index = etat.index; enLecture = !!etat.playing; afficherLecture(); memoriserPosition();
    if (vue === 'lire') lecture.suivreAudio(index, enLecture);
  }
});

// ---------- Mode Lire ----------
const lecture = creerLecture({
  quandPosition: (i) => { if (!doc) return; index = i; memoriserPosition('lecture'); },
  quandFin: () => { clearTimeout(sauvegardeEnAttente); if (doc && !doc.fini) { doc.fini = true; biblio.majMeta(doc.id, { fini: true, position: doc.phrases.length, posSource: 'lecture' }); } },
  quandQuitter: () => afficherVue('accueil'),
  quandSommaire: () => ouvrirSommaire(),
  quandPauseAudio: () => Lecteur.toggle(),
  quandMessage: (t) => messageCourt(t),
});
for (const b of document.querySelectorAll('.bascule button')) b.onclick = () => basculer(b.dataset.mode);

// ---------- Boutons ----------
$('fichier').onchange = (e) => { const f = [...e.target.files]; e.target.value = ''; importer(f); };
$('retour').onclick = () => afficherVue('accueil');
$('reglages').onclick = () => afficherVue('reglages');
$('bLire').onclick = () => lire();
$('bPrec').onclick = () => allerA(index - 1, false);
$('bSuiv').onclick = () => allerA(index + 1, false);
$('bSommaire').onclick = ouvrirSommaire;
$('fermerSommaire').onclick = () => { $('sommaire').hidden = true; };
$('sommaire').onclick = (e) => { if (e.target.id === 'sommaire') $('sommaire').hidden = true; };
for (const el of document.querySelectorAll('[data-icone]')) el.innerHTML = ICONES[el.dataset.icone] || '';
$('vitesse').value = vitesse();
const leCadran = cadran({ zone: $('cadran'), graduations: $('cadranGraduations'), aiguille: $('cadranAiguille'), curseur: $('vitesse') });
leCadran.montrer(vitesse());
$('vitesseVal').textContent = fmtVitesse(vitesse());
$('vitesse').oninput = () => { $('vitesseVal').textContent = fmtVitesse(Number($('vitesse').value)); };
$('vitesse').onchange = () => { const v = Number($('vitesse').value); localStorage.setItem('vitesse', v); Lecteur.setRate({ rate: v }); oublierMesure(); afficherLecture(); };
$('bNotif').onclick = async () => { await Lecteur.askNotifications(); rafraichirReglages(); };
$('bBat').onclick = () => Lecteur.askBattery();
$('bMaj').onclick = rechercherMaj;
$('bTelecharger').onclick = () => { if (majTrouvee) maj.appliquer(majTrouvee); };
$('bExporter').onclick = exporterBibliotheque;
$('fSauvegarde').onchange = (e) => { const f = e.target.files[0]; e.target.value = ''; restaurerBibliotheque(f); };
$('bTts').onclick = () => Lecteur.openTtsSettings().catch(() => messageCourt('Réglages introuvables', true));

// Bouton « retour » d'Android : revenir à l'accueil au lieu de quitter
if (window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()) {
  const App = window.Capacitor.registerPlugin('App');
  App.addListener('backButton', () => {
    if (!$('sommaire').hidden) $('sommaire').hidden = true;
    else if (vue === 'lire' && lecture.retour()) { /* panneau ou barres fermés */ }
    else if (vue !== 'accueil') afficherVue('accueil');
    else App.minimizeApp(); // la lecture continue en arrière-plan
  });
}

// Fichier reçu par « Partager » ou « Ouvrir avec »
let partageEnCours = false;
async function verifierFichierPartage() {
  if (!Lecteur.fichierRecu || partageEnCours) return;
  partageEnCours = true;
  const fichiers = [];
  try {
    for (let n = 0; n < 200; n++) {
      const r = await Lecteur.fichierRecu();
      if (!r || !r.donnees) break;
      const bin = atob(r.donnees);
      const octets = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) octets[i] = bin.charCodeAt(i);
      fichiers.push(new File([octets], r.nom || 'document', { type: r.type || '' }));
    }
  } catch (e) { messageCourt(e.message || 'Fichier partagé illisible', true); }
  try { if (fichiers.length) await importer(fichiers); } finally { partageEnCours = false; }
}
Lecteur.addListener('fichier', verifierFichierPartage);
document.addEventListener('visibilitychange', () => { if (!document.hidden) verifierFichierPartage(); });

afficherVue('accueil');
reunirDoublons().catch(() => { /* on réessaiera au prochain démarrage */ }).finally(verifierFichierPartage);
maj.demarrer();
