// Liseuse — mode Lire : le texte en pages (ou en défilement continu), avec réglages de confort.
// Le module affiche un chapitre à la fois. Il signale la phrase en haut de la page (position partagée avec l'écoute).

import { avancement } from './lib/document.js';

const CLE = 'lecture-reglages';
const DEFAUT = { theme: 'papier', taille: 20, police: 'literata', interligne: '1.6', marges: '24', align: 'justifie', mise: 'pages', eveil: true };
const COULEUR_BARRE = { papier: '#f7f2e8', sepia: '#efe3cc', nuit: '#16181c', noir: '#000000' };

export function lireReglages() {
  try { return { ...DEFAUT, ...JSON.parse(localStorage.getItem(CLE) || '{}') }; } catch { return { ...DEFAUT }; }
}
function ecrireReglages(r) { try { localStorage.setItem(CLE, JSON.stringify(r)); } catch { /* stockage plein : réglage non gardé */ } }

// Regroupe les phrases d'un chapitre en paragraphes [debut, fin).
// Anciens documents (sans paragraphes enregistrés) : regroupement approché, nouveau paragraphe à chaque réplique.
export function paragraphesDe(doc, debut, fin) {
  const res = [];
  if (Array.isArray(doc.paragraphes) && doc.paragraphes.length) {
    const d = doc.paragraphes.filter((i) => i >= debut && i < fin);
    if (!d.length || d[0] !== debut) d.unshift(debut);
    for (let k = 0; k < d.length; k++) res.push([d[k], k + 1 < d.length ? d[k + 1] : fin]);
    return res;
  }
  let a = debut;
  for (let i = debut + 1; i <= fin; i++) {
    const coupe = i === fin || /^[—–-]\s/.test(doc.phrases[i]) || /^[—–-]\s/.test(doc.phrases[i - 1]) || i - a >= 5;
    if (coupe) { res.push([a, i]); a = i; }
  }
  return res;
}

// Une phrase courte sans ponctuation finale, seule dans son paragraphe, en tête de chapitre = titre.
function estTitre(phrase) {
  return phrase.length <= 90 && !/[.!?…:;,]$/.test(phrase.trim());
}

export function creerLecture(o) {
  const $ = (id) => document.getElementById(id);
  const vue = $('vLire'), cadre = $('lCadre'), flux = $('lFlux');
  let doc = null, fichiers = {}, chap = 0, page = 0, nbPages = 1, pas = 1, spans = [], index = 0;
  let reg = lireReglages();
  let audio = { lecture: false, suivre: true, index: -1 };
  let verrou = null, chromeVisible = false, minuteChrome = null;

  // ---------- Réglages ----------
  function appliquerReglages() {
    vue.dataset.theme = reg.theme;
    vue.dataset.police = reg.police;
    vue.dataset.mise = reg.mise;
    vue.dataset.align = reg.align;
    vue.style.setProperty('--l-taille', reg.taille + 'px');
    vue.style.setProperty('--l-interligne', reg.interligne);
    vue.style.setProperty('--l-marge', reg.marges + 'px');
    document.querySelector('meta[name="theme-color"]').setAttribute('content', COULEUR_BARRE[reg.theme] || '#14161a');
    for (const [id, cle] of [['lrTheme', 'theme'], ['lrPolice', 'police'], ['lrInterligne', 'interligne'], ['lrMarges', 'marges'], ['lrAlign', 'align'], ['lrMise', 'mise']]) {
      for (const b of $(id).querySelectorAll('button')) {
        const oui = b.dataset.v === String(reg[cle]);
        b.classList.toggle('actif', oui);
        b.setAttribute('aria-pressed', oui);
      }
    }
    $('lrTaille').value = reg.taille;
    $('lrEveil').checked = !!reg.eveil;
  }
  function changer(cle, valeur) {
    const garde = index;
    reg = { ...reg, [cle]: valeur };
    ecrireReglages(reg);
    appliquerReglages();
    if (cle === 'eveil') { gererEveil(); return; }
    if (cle === 'theme') return;
    if (doc) afficherIndex(garde, false);
  }
  for (const [id, cle] of [['lrTheme', 'theme'], ['lrPolice', 'police'], ['lrInterligne', 'interligne'], ['lrMarges', 'marges'], ['lrAlign', 'align'], ['lrMise', 'mise']]) {
    $(id).addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) changer(cle, b.dataset.v); });
  }
  $('lrTaille').addEventListener('change', () => changer('taille', Number($('lrTaille').value)));
  $('lrMoins').onclick = () => changer('taille', Math.max(14, reg.taille - 1));
  $('lrPlus').onclick = () => changer('taille', Math.min(30, reg.taille + 1));
  $('lrEveil').onchange = () => changer('eveil', $('lrEveil').checked);

  // ---------- Écran allumé ----------
  async function gererEveil() {
    const voulu = reg.eveil && !vue.hidden && !document.hidden;
    try {
      if (voulu && !verrou && navigator.wakeLock) {
        verrou = await navigator.wakeLock.request('screen');
        verrou.addEventListener('release', () => { verrou = null; });
      } else if (!voulu && verrou) { await verrou.release(); verrou = null; }
    } catch { verrou = null; /* non disponible : l'écran suit le réglage du téléphone */ }
  }
  document.addEventListener('visibilitychange', gererEveil);

  // ---------- Construction d'un chapitre ----------
  function limites(c) {
    const debut = doc.chapitres[c].debut;
    const fin = c + 1 < doc.chapitres.length ? doc.chapitres[c + 1].debut : doc.phrases.length;
    return [debut, fin];
  }
  function chapitreDeIndex(i) {
    let c = 0;
    for (let k = 0; k < doc.chapitres.length; k++) if (doc.chapitres[k].debut <= i) c = k;
    return c;
  }
  function phraseSpan(i) {
    const s = document.createElement('span');
    s.dataset.i = i;
    const t = doc.phrases[i];
    let fait = 0;
    for (const [a, b, f] of (doc.styles && doc.styles[i]) || []) { // italique et gras du livre
      if (a < fait || b <= a) continue;
      s.append(t.slice(fait, a));
      const e = document.createElement(f & 1 ? 'em' : 'strong');
      if (f === 3) { const g = document.createElement('strong'); g.textContent = t.slice(a, b); e.append(g); } else e.textContent = t.slice(a, b);
      s.append(e);
      fait = b;
    }
    s.append(t.slice(fait));
    return s;
  }
  function remplir(el, a, b) {
    for (let i = a; i < b; i++) {
      if (i > a) el.append(' ');
      el.append(phraseSpan(i));
    }
  }
  // Illustrations placées avant la phrase « avant » ; taille fixée d'avance pour que le découpage en pages soit juste.
  function ajouterImages(c, avant) {
    for (const im of doc.images || []) {
      const f = im.chapitre === c && im.avant === avant && fichiers[im.src];
      if (!f) continue;
      const st = getComputedStyle(flux);
      const l = flux.clientWidth - parseFloat(st.paddingLeft) - parseFloat(st.paddingRight);
      const k = Math.min(1, l / f.l, (cadre.clientHeight * 0.9) / f.h);
      const fig = document.createElement('figure');
      const img = document.createElement('img');
      img.src = f.src;
      img.alt = im.alt || '';
      img.draggable = false;
      img.style.width = Math.floor(f.l * k) + 'px';
      img.style.height = Math.floor(f.h * k) + 'px';
      fig.append(img);
      flux.append(fig);
    }
  }
  function construireChapitre(c) {
    chap = c;
    flux.textContent = '';
    const [debut, fin] = limites(c);
    const paras = paragraphesDe(doc, debut, fin);
    let k = 0;
    ajouterImages(c, debut);
    const tete = document.createElement('header');
    tete.className = 'l-tete';
    const h = document.createElement('h2');
    if (paras.length && ((paras[0][1] - paras[0][0] === 1 && estTitre(doc.phrases[paras[0][0]])) || doc.phrases.slice(...paras[0]).join(' ') === doc.chapitres[c].titre)) {
      remplir(h, paras[0][0], paras[0][1]);
      k = 1;
    } else {
      h.textContent = doc.chapitres[c].titre;
    }
    const orne = document.createElement('div');
    orne.className = 'l-orne';
    orne.textContent = '❦';
    tete.append(h, orne);
    flux.append(tete);
    let premier = true;
    for (; k < paras.length; k++) {
      const [a, b] = paras[k];
      if (a !== debut) ajouterImages(c, a);
      const p = document.createElement('p');
      if (premier) { p.className = 'premier'; premier = false; }
      remplir(p, a, b);
      flux.append(p);
    }
    ajouterImages(c, fin);
    if (c === doc.chapitres.length - 1) {
      const f = document.createElement('div');
      f.className = 'l-fin';
      f.textContent = 'Fin';
      flux.append(f);
    } else if (reg.mise === 'continu') {
      const n = document.createElement('button');
      n.className = 'l-suite';
      n.textContent = `Chapitre suivant : ${doc.chapitres[c + 1].titre} ›`;
      n.onclick = (e) => { e.stopPropagation(); allerChapitre(c + 1, 0); };
      flux.append(n);
    }
    spans = [...flux.querySelectorAll('span[data-i]')];
    if (audio.lecture) marquerVoix(audio.index);
  }

  // ---------- Mesure des pages ----------
  function mesurer() {
    flux.style.transition = 'none';
    flux.style.transform = 'none';
    if (reg.mise !== 'pages') { flux.style.columnWidth = ''; flux.style.columnGap = ''; nbPages = 1; pas = 1; return; }
    const w = cadre.clientWidth;
    const gap = Math.round(Number(reg.marges) * 2);
    flux.style.columnWidth = w + 'px';
    flux.style.columnGap = gap + 'px';
    pas = w + gap;
    const base = flux.getBoundingClientRect().left;
    let droite = 0;
    for (const el of flux.children) {
      const rects = el.getClientRects();
      if (rects.length) droite = Math.max(droite, rects[rects.length - 1].right - base);
    }
    nbPages = Math.max(1, Math.floor((droite - 1) / pas) + 1);
  }
  function xDe(span) {
    const r = span.getClientRects();
    return (r.length ? r[0].left : span.getBoundingClientRect().left) - flux.getBoundingClientRect().left;
  }
  function yDe(span) {
    const r = span.getClientRects();
    return (r.length ? r[0].top : span.getBoundingClientRect().top) - flux.getBoundingClientRect().top;
  }
  function pageDeIndex(i) {
    const s = spans.find((x) => Number(x.dataset.i) === i) || spans[0];
    if (!s || reg.mise !== 'pages') return 0;
    return Math.max(0, Math.min(nbPages - 1, Math.floor((xDe(s) + 2) / pas)));
  }
  // Première phrase qui commence sur la page affichée (ou celle qui la traverse).
  function indexDeLaPage() {
    if (!spans.length) return limites(chap)[0];
    if (reg.mise === 'pages') {
      const gauche = page * pas - 2, droite = page * pas + pas - 2;
      let lo = 0, hi = spans.length;
      while (lo < hi) { const m = (lo + hi) >> 1; if (xDe(spans[m]) < gauche) lo = m + 1; else hi = m; }
      if (lo < spans.length && xDe(spans[lo]) < droite) return Number(spans[lo].dataset.i);
      return Number(spans[Math.max(0, lo - 1)].dataset.i);
    }
    const haut = cadre.scrollTop - 4;
    let lo = 0, hi = spans.length;
    while (lo < hi) { const m = (lo + hi) >> 1; const s = spans[m]; if (yDe(s) + s.offsetHeight < haut) lo = m + 1; else hi = m; }
    return Number(spans[Math.min(lo, spans.length - 1)].dataset.i);
  }

  // ---------- Affichage d'une page ----------
  function montrerPage(p, anime) {
    page = Math.max(0, Math.min(p, nbPages - 1));
    if (reg.mise === 'pages') {
      const reduit = matchMedia('(prefers-reduced-motion: reduce)').matches;
      flux.style.transition = anime && !reduit ? 'transform 240ms cubic-bezier(.2,.7,.3,1)' : 'none';
      flux.style.transform = `translate3d(${-page * pas}px,0,0)`;
    }
    majPied();
  }
  function noterPosition() {
    index = indexDeLaPage();
    majPied();
    if (!audio.lecture) o.quandPosition(index);
    const [, fin] = limites(chap);
    if (chap === doc.chapitres.length - 1 && (reg.mise === 'pages' ? page === nbPages - 1 : cadre.scrollTop + cadre.clientHeight >= cadre.scrollHeight - 8) && fin > 0) {
      if (!audio.lecture) o.quandFin();
    }
  }
  function majPied() {
    if (!doc) return;
    const titre = doc.chapitres[chap] ? doc.chapitres[chap].titre : '';
    const pc = Math.round(avancement(index, doc.phrases.length, doc.depart) * 100);
    $('lpChap').textContent = titre;
    $('lhChap').textContent = titre;
    $('lpNum').textContent = reg.mise === 'pages' ? `${page + 1} / ${nbPages} · ${pc} %` : `${pc} %`;
    const cur = $('lCurseur');
    cur.hidden = reg.mise !== 'pages';
    cur.max = nbPages - 1;
    cur.value = page;
    $('lChapPrec').disabled = chap === 0;
    $('lChapSuiv').disabled = chap >= doc.chapitres.length - 1;
  }
  function afficherIndex(i, anime) {
    i = Math.max(0, Math.min(i, doc.phrases.length - 1));
    const c = chapitreDeIndex(i);
    construireChapitre(c);
    mesurer();
    if (reg.mise === 'pages') {
      montrerPage(pageDeIndex(i), anime);
    } else {
      const s = spans.find((x) => Number(x.dataset.i) === i);
      const [debut] = limites(c);
      cadre.scrollTop = s && i !== debut ? Math.max(0, yDe(s) - 8) : 0;
      majPied();
    }
    index = i;
    majPied();
  }
  function allerChapitre(c, quellePage) {
    if (!doc || c < 0 || c >= doc.chapitres.length) return;
    construireChapitre(c);
    mesurer();
    if (reg.mise === 'pages') montrerPage(quellePage === 'fin' ? nbPages - 1 : 0, false);
    else cadre.scrollTop = quellePage === 'fin' ? cadre.scrollHeight : 0;
    arreterSuivi();
    noterPosition();
  }
  function tourner(sens) {
    if (!doc) return;
    if (reg.mise !== 'pages') {
      cadre.scrollBy({ top: sens * (cadre.clientHeight - 48), behavior: 'smooth' });
      return;
    }
    arreterSuivi();
    if (sens > 0) {
      if (page < nbPages - 1) montrerPage(page + 1, true);
      else if (chap < doc.chapitres.length - 1) allerChapitre(chap + 1, 0);
      else { o.quandMessage('Fin du document.'); return; }
    } else {
      if (page > 0) montrerPage(page - 1, true);
      else if (chap > 0) allerChapitre(chap - 1, 'fin');
      else return;
    }
    noterPosition();
  }

  // ---------- Barres d'outils ----------
  function montrerChrome(oui) {
    chromeVisible = oui;
    vue.classList.toggle('chrome', oui);
    if (!oui) $('lReglages').hidden = true;
    clearTimeout(minuteChrome);
  }

  // ---------- Voix pendant la lecture ----------
  function marquerVoix(i) {
    for (const s of flux.querySelectorAll('span.voix')) s.classList.remove('voix');
    if (!audio.lecture || i < 0) return;
    const s = spans.find((x) => Number(x.dataset.i) === i);
    if (s) s.classList.add('voix');
  }
  function arreterSuivi() {
    if (!audio.lecture || !audio.suivre) return;
    audio.suivre = false;
    majAudio();
  }
  function majAudio() {
    $('lAudio').hidden = !audio.lecture;
    $('laSuivre').hidden = audio.suivre;
  }
  function suivreAudio(i, enLecture) {
    audio.lecture = enLecture;
    if (!enLecture) audio.suivre = true;
    if (i >= 0) audio.index = i;
    majAudio();
    if (!doc || vue.hidden) return;
    if (!enLecture) { marquerVoix(-1); return; }
    if (audio.suivre) {
      const c = chapitreDeIndex(audio.index);
      if (c !== chap) { construireChapitre(c); mesurer(); }
      marquerVoix(audio.index);
      if (reg.mise === 'pages') {
        const p = pageDeIndex(audio.index);
        if (p !== page || c !== chap) montrerPage(p, true);
      } else {
        const s = flux.querySelector('span.voix');
        if (s) {
          const y = yDe(s);
          if (y < cadre.scrollTop || y > cadre.scrollTop + cadre.clientHeight * 0.75) cadre.scrollTo({ top: Math.max(0, y - cadre.clientHeight / 3), behavior: 'smooth' });
        }
      }
      index = audio.index;
      majPied();
    } else marquerVoix(audio.index);
  }
  $('laSuivre').onclick = (e) => { e.stopPropagation(); audio.suivre = true; majAudio(); suivreAudio(audio.index, true); };
  $('laPause').onclick = (e) => { e.stopPropagation(); o.quandPauseAudio(); };

  // ---------- Gestes ----------
  let appui = null;
  cadre.addEventListener('pointerdown', (e) => { appui = { x: e.clientX, y: e.clientY, t: Date.now() }; });
  cadre.addEventListener('pointerup', (e) => {
    if (!appui) return;
    const dx = e.clientX - appui.x, dy = e.clientY - appui.y, duree = Date.now() - appui.t;
    appui = null;
    if (e.target.closest('button')) return;
    const selection = window.getSelection ? window.getSelection() : null;
    if (reg.mise === 'pages' && Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.3) {
      if (selection) selection.removeAllRanges();
      if (chromeVisible) montrerChrome(false);
      tourner(dx < 0 ? 1 : -1);
      return;
    }
    if (Math.abs(dx) > 12 || Math.abs(dy) > 12 || duree > 600) return;
    // un mot sélectionné (copier, traduire) : le premier toucher annule seulement la sélection
    if (selection && String(selection)) { selection.removeAllRanges(); return; }
    if (chromeVisible) { montrerChrome(false); return; }
    const x = e.clientX / window.innerWidth;
    if (reg.mise === 'pages' && x < 0.3) tourner(-1);
    else if (reg.mise === 'pages' && x > 0.7) tourner(1);
    else montrerChrome(true);
  });
  let attenteDefil = null;
  cadre.addEventListener('scroll', () => {
    if (reg.mise !== 'continu') return;
    clearTimeout(attenteDefil);
    attenteDefil = setTimeout(() => { if (!audio.lecture || !audio.suivre) noterPosition(); }, 200);
  }, { passive: true });
  cadre.addEventListener('touchmove', () => { if (reg.mise === 'continu') arreterSuivi(); }, { passive: true });
  document.addEventListener('keydown', (e) => {
    if (vue.hidden || e.target.tagName === 'INPUT') return;
    if (['ArrowRight', 'PageDown', ' '].includes(e.key)) { e.preventDefault(); tourner(1); }
    if (['ArrowLeft', 'PageUp'].includes(e.key)) { e.preventDefault(); tourner(-1); }
  });
  $('lCurseur').addEventListener('input', () => { arreterSuivi(); montrerPage(Number($('lCurseur').value), false); });
  $('lCurseur').addEventListener('change', () => noterPosition());
  $('lChapPrec').onclick = () => allerChapitre(chap - 1, 0);
  $('lChapSuiv').onclick = () => allerChapitre(chap + 1, 0);
  $('lAa').onclick = () => { $('lReglages').hidden = !$('lReglages').hidden; };
  $('lRetour').onclick = () => o.quandQuitter();
  $('lSommaire').onclick = () => o.quandSommaire();
  let attenteTaille = null;
  window.addEventListener('resize', () => {
    if (vue.hidden || !doc) return;
    clearTimeout(attenteTaille);
    attenteTaille = setTimeout(() => afficherIndex(index, false), 150);
  });

  appliquerReglages();

  return {
    get index() { return index; },
    get ouvert() { return !vue.hidden; },
    ouvrir(d, i, etatAudio, imgs = {}) {
      doc = d;
      fichiers = imgs;
      vue.hidden = false;
      document.body.classList.add('immersif');
      $('lhTitre').textContent = d.titre;
      flux.lang = d.langue === 'es' ? 'es' : 'fr';
      audio = { lecture: !!(etatAudio && etatAudio.lecture), suivre: true, index: etatAudio ? etatAudio.index : -1 };
      appliquerReglages();
      afficherIndex(audio.lecture && audio.index >= 0 ? audio.index : i, false);
      majAudio();
      if (audio.lecture) marquerVoix(audio.index);
      montrerChrome(true);
      minuteChrome = setTimeout(() => montrerChrome(false), 2500);
      gererEveil();
      // la police se charge après le premier affichage : on remesure sans perdre la place
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (doc === d && !vue.hidden) afficherIndex(index, false); });
    },
    fermer() {
      vue.hidden = true;
      document.body.classList.remove('immersif');
      document.querySelector('meta[name="theme-color"]').setAttribute('content', '#14161a');
      montrerChrome(false);
      gererEveil();
    },
    allerA(i) { arreterSuivi(); afficherIndex(i, false); noterPosition(); },
    suivreAudio,
    // Bouton « retour » d'Android : ferme d'abord ce qui est ouvert. Renvoie true si quelque chose a été fermé.
    retour() {
      if (!$('lReglages').hidden) { $('lReglages').hidden = true; return true; }
      if (chromeVisible) { montrerChrome(false); return true; }
      return false;
    },
  };
}
