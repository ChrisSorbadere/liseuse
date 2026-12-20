// Liseuse — mises à jour.
// - APK : l'appli web embarquée se met à jour « en direct » (plugin LiveUpdate) : le paquet web est
//   téléchargé depuis GitHub et appliqué sans réinstaller l'APK. Un nouvel APK n'est demandé que si
//   version.json l'exige (champ « natif » = build APK minimal).
// - Recherche automatique au démarrage et à chaque retour dans l'appli (au plus une fois par heure) :
//   appliquée tout de suite si rien n'a été touché, sinon bandeau « Redémarrer » visible sur tous les écrans.

const DEPOT = 'ChrisSorbadere/liseuse';
// lu directement dans le dépôt : ne dépend pas de GitHub Pages
const VERSION_DEPOT = `https://raw.githubusercontent.com/${DEPOT}/main/app/version.json`;
const INTERVALLE = 3600000;

const natif = () => !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
const plugins = {};
const plugin = (nom) => (natif() ? (plugins[nom] || (plugins[nom] = window.Capacitor.registerPlugin(nom))) : null);
const pluginDispo = (nom) => natif() && !!(window.Capacitor.isPluginAvailable && window.Capacitor.isPluginAvailable(nom));

export function plusRecente(a, b) {
  const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
}

export function creerMaj({ VERSION, message, peutRecharger }) {
  // Accès aux fonctions natives, remplaçables dans les tests (window.LISEUSE_FAUX_MAJ).
  const faux = () => window.LISEUSE_FAUX_MAJ || null;
  const LU = () => (faux() ? faux().LiveUpdate : plugin('LiveUpdate'));
  const enApk = () => (faux() ? true : natif());
  const liveDispo = () => (faux() ? !!faux().LiveUpdate : pluginDispo('LiveUpdate'));

  // l'appli a bien démarré : pas de retour automatique à la version précédente
  if (liveDispo()) { try { LU().ready().catch(() => {}); } catch { /* sans effet hors APK */ } }

  async function buildInstalle() {
    if (faux()) return faux().build;
    try { const i = await plugin('App').getInfo(); return Number(i.build) || 0; } catch { return 0; }
  }
  async function versionPubliee() {
    const r = await fetch(enApk() ? VERSION_DEPOT : './version.json?t=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) throw new Error('site injoignable (' + r.status + ')');
    const j = await r.json();
    if (!j || !j.version) throw new Error('version publiée illisible');
    return { version: String(j.version), natif: Number(j.natif) || 0 };
  }
  async function dernierApk() {
    const r = await fetch(`https://api.github.com/repos/${DEPOT}/releases/latest`, { headers: { Accept: 'application/vnd.github+json' }, cache: 'no-store' });
    if (!r.ok) throw new Error('GitHub ne répond pas (' + r.status + ')');
    const j = await r.json();
    const m = /^v([\d.]+)-b(\d+)$/.exec(j.tag_name || ''), apk = (j.assets || []).find((a) => /\.apk$/i.test(a.name));
    if (!m || !apk) throw new Error('version publiée illisible');
    return { version: m[1], build: Number(m[2]), url: apk.browser_download_url, taille: apk.size };
  }

  /** { type: 'aucune' | 'paquet' | 'apk' | 'web', ... } */
  async function chercher() {
    const pub = await versionPubliee();
    if (!enApk()) return plusRecente(pub.version, VERSION) ? { type: 'web', version: pub.version } : { type: 'aucune' };
    const build = await buildInstalle();
    if (build < pub.natif || !liveDispo()) {
      if (!plusRecente(pub.version, VERSION) && build >= pub.natif) return { type: 'aucune' };
      const a = await dernierApk();
      return a.build > build ? { type: 'apk', ...a } : { type: 'aucune' };
    }
    if (plusRecente(pub.version, VERSION)) {
      return { type: 'paquet', version: pub.version, url: `https://github.com/${DEPOT}/releases/download/web-v${pub.version}/liseuse-web-${pub.version}.zip` };
    }
    return { type: 'aucune' };
  }

  const prets = new Set();
  async function preparerPaquet(r) {
    if (prets.has(r.version)) return;
    try { await LU().downloadBundle({ url: r.url, bundleId: r.version }); }
    catch (e) { if (!/exist/i.test(String(e && e.message))) throw e; } // déjà téléchargé
    await LU().setNextBundle({ bundleId: r.version });
    prets.add(r.version);
  }
  function recharger() { message('Redémarrage…'); setTimeout(() => LU().reload(), 400); }
  async function appliquer(r) {
    if (r.type === 'paquet') {
      message(`Téléchargement de la version ${r.version}…`);
      try { await preparerPaquet(r); recharger(); } catch (e) { message('Mise à jour impossible : ' + (e.message || e), true); }
    } else if (r.type === 'apk') {
      window.location.href = r.url; // Chrome télécharge l'APK
    } else if (r.type === 'web') {
      window.location.reload();
    }
  }

  // ---------- Bandeau (sur tous les écrans) ----------
  function bandeau(texte, action, clic) {
    let b = document.getElementById('bandeau-maj');
    if (!b) { b = document.createElement('button'); b.id = 'bandeau-maj'; b.className = 'bandeau-maj'; document.body.append(b); }
    b.textContent = '';
    const s = document.createElement('span'); s.textContent = texte;
    const a = document.createElement('b'); a.textContent = action;
    b.append(s, a);
    b.onclick = clic;
  }
  function masquerBandeau() { const b = document.getElementById('bandeau-maj'); if (b) b.remove(); }

  // ---------- Recherche automatique ----------
  let derniere = 0, enCours = false, touche = false;
  const marquer = () => { touche = true; };
  ['pointerdown', 'keydown', 'wheel'].forEach((t) => addEventListener(t, marquer, { capture: true, passive: true }));

  async function auto({ force = false } = {}) {
    if (enCours || !navigator.onLine || (!force && Date.now() - derniere < INTERVALLE)) return 'ignoree';
    enCours = true; derniere = Date.now();
    try {
      const r = await chercher();
      if (r.type === 'aucune') { masquerBandeau(); return 'aucune'; }
      if (r.type === 'paquet') {
        await preparerPaquet(r); // téléchargé en arrière-plan
        if (!touche && peutRecharger()) { message(`Mise à jour vers la version ${r.version}…`); setTimeout(() => LU().reload(), 900); return 'appliquee'; }
        bandeau(`Version ${r.version} prête`, 'Redémarrer', () => LU().reload());
        return 'bandeau';
      }
      if (r.type === 'web' && !touche && peutRecharger()) { window.location.reload(); return 'appliquee'; }
      bandeau(`Version ${r.version} disponible`, r.type === 'apk' ? 'Installer' : 'Mettre à jour', () => appliquer(r));
      return 'bandeau';
    } catch { return 'erreur'; } finally { enCours = false; }
  }
  const auRetour = () => { touche = false; setTimeout(() => auto(), 1500); };
  if (natif()) { try { plugin('App').addListener('appStateChange', (e) => { if (e && e.isActive) auRetour(); }); } catch { /* rien */ } }
  else document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') auRetour(); });
  addEventListener('online', () => auto());

  return {
    chercher, appliquer, auto, masquerBandeau,
    // pour l'affichage dans les réglages
    async infos() { return { version: VERSION, build: enApk() ? await buildInstalle() : 0 }; },
    demarrer() { setTimeout(() => auto({ force: true }), 4000); },
  };
}

export { natif, plugin, pluginDispo };
