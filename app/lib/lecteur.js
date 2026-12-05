// Accès au lecteur : module natif de l'APK (Reader) ; dans un navigateur, repli sur la synthèse vocale du navigateur.
export function obtenirLecteur() {
  if (window.LISEUSE_FAUX_LECTEUR) return window.LISEUSE_FAUX_LECTEUR;
  const Cap = window.Capacitor;
  if (Cap && Cap.isNativePlatform && Cap.isNativePlatform()) return Cap.registerPlugin('Reader');
  return lecteurNavigateur();
}

function lecteurNavigateur() {
  const ecouteurs = {};
  const emettre = (n, d) => (ecouteurs[n] || []).forEach((f) => f(d));
  let phrases = [], index = 0, lang = 'fr-FR', rate = 1, docId = '', lecture = false, jeton = 0;
  const positions = JSON.parse(localStorage.getItem('positions-web') || '{}');
  const dire = () => {
    if (!lecture) return;
    if (index >= phrases.length) { lecture = false; emettre('state', { playing: false }); emettre('end', {}); return; }
    const mon = ++jeton;
    const u = new SpeechSynthesisUtterance(phrases[index]);
    u.lang = lang; u.rate = rate;
    u.onstart = () => { positions[docId] = index; localStorage.setItem('positions-web', JSON.stringify(positions)); emettre('progress', { index, gap: 0 }); };
    u.onend = () => { if (mon !== jeton || !lecture) return; index++; dire(); };
    speechSynthesis.speak(u);
  };
  return {
    async start(o) { speechSynthesis.cancel(); ({ sentences: phrases, index, lang, rate, docId } = { ...o, sentences: o.sentences }); lecture = true; emettre('state', { playing: true }); dire(); },
    async toggle() { lecture = !lecture; jeton++; speechSynthesis.cancel(); emettre('state', { playing: lecture }); if (lecture) dire(); },
    async stop() { lecture = false; jeton++; speechSynthesis.cancel(); emettre('state', { playing: false }); },
    async seek({ index: i }) { index = i; jeton++; speechSynthesis.cancel(); if (lecture) dire(); else emettre('progress', { index, gap: 0 }); },
    async setRate({ rate: r }) { rate = r; if (lecture) { jeton++; speechSynthesis.cancel(); dire(); } },
    async state() { return { playing: lecture, index, docId }; },
    async position({ docId: id }) { return { index: positions[id] ?? -1 }; },
    async info() { return { engine: 'navigateur (aperçu, sans écran éteint)', enginePackage: '', notifications: true, batteryFree: true, web: true }; },
    async askNotifications() {}, async askBattery() {}, async openTtsSettings() {},
    addListener(n, f) { (ecouteurs[n] ||= []).push(f); return Promise.resolve({ remove() {} }); },
  };
}
