# T6-T12 — parcours complet dans l'interface, avec un faux lecteur natif (pas de son).
import os, sys, time, json
from playwright.sync_api import sync_playwright, expect

BASE = 'http://localhost:8765/app/'
FX = os.path.join(os.path.dirname(__file__), 'fixtures')
FAUX = """
(() => {
  const ec = {}; const emit = (n, d) => (ec[n] || []).forEach((f) => f(d));
  const pos = JSON.parse(localStorage.getItem('faux-pos') || '{}');
  let s = { phrases: [], index: 0, playing: false, docId: '', lang: '', rate: 1 }, t = null;
  const tick = () => { clearInterval(t); t = setInterval(() => {
      if (!s.playing) return;
      if (s.index >= s.phrases.length - 1) { s.playing = false; emit('state', { playing: false }); emit('end', {}); return; }
      s.index++; pos[s.docId] = s.index; localStorage.setItem('faux-pos', JSON.stringify(pos)); emit('progress', { index: s.index, gap: 0 });
    }, 250); };
  window.appels = [];
  window.LISEUSE_FAUX_LECTEUR = {
    async start(o) { window.appels.push(['start', o.lang, o.sentences.length, o.index, o.rate]); s = { phrases: o.sentences, index: o.index, playing: true, docId: o.docId, lang: o.lang, rate: o.rate }; emit('state', { playing: true }); emit('progress', { index: s.index, gap: 0 }); tick(); },
    async toggle() { window.appels.push(['toggle']); s.playing = !s.playing; emit('state', { playing: s.playing }); },
    async stop() { s.playing = false; s.docId = ''; emit('state', { playing: false }); },
    async seek({ index }) { window.appels.push(['seek', index]); s.index = index; pos[s.docId] = index; emit('progress', { index, gap: 0 }); },
    async setRate({ rate }) { window.appels.push(['rate', rate]); s.rate = rate; },
    async state() { return { playing: s.playing, index: s.index, docId: s.docId }; },
    async position({ docId }) { return { index: pos[docId] ?? -1 }; },
    async appInfo() { return { version: '0.3.0', build: '10' }; },
    async info() { return { engine: 'SherpaTTS', enginePackage: 'org.woheller69.ttsengine', notifications: true, batteryFree: false }; },
    async askNotifications() {}, async askBattery() {}, async openTtsSettings() {},
    async fichierRecu() { return (window.fauxFichiers || []).shift() || {}; },
    addListener(n, f) { (ec[n] ||= []).push(f); return Promise.resolve({ remove() {} }); },
  };
  window.envoyerFichier = (...f) => { window.fauxFichiers = f; emit('fichier', {}); };
})();
"""
ok = 0
def verifie(cond, msg):
    global ok
    if not cond: raise AssertionError(msg)
    ok += 1; print('  ✓', msg)

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 390, 'height': 844})
    ctx.add_init_script(FAUX)
    pg = ctx.new_page()
    erreurs = []
    pg.on('pageerror', lambda e: erreurs.append(str(e)))
    pg.on('console', lambda m: m.type == 'error' and erreurs.append(m.text))
    pg.goto(BASE)
    expect(pg.locator('#vide')).to_be_visible()
    verifie(True, 'bibliothèque vide : invitation à ajouter un document')

    # EPUB français
    pg.set_input_files('#fichier', os.path.join(FX, 'voyage-fr.epub'))
    expect(pg.locator('#vLecteur')).to_be_visible(timeout=10000)
    verifie(pg.inner_text('#titreBarre') == 'Le Voyage', 'EPUB ouvert, titre affiché')
    verifie(pg.inner_text('#lChapitre') == 'Chapitre 1', 'chapitre affiché')
    pg.click('#bLire'); time.sleep(0.8)
    a = pg.evaluate('window.appels')
    verifie(a[0][0] == 'start' and a[0][1] == 'fr-FR', 'lecture lancée en français (détection automatique)')
    verifie('⏸' in pg.inner_text('#bLire'), 'bouton en mode pause pendant la lecture')
    pg.click('#bLire'); time.sleep(0.2)
    idx = int(pg.inner_text('#lPos').split()[1]) - 1
    verifie(idx > 0, f'la position avance (phrase {idx + 1})')

    # Sommaire
    pg.click('#bSommaire')
    expect(pg.locator('#sommaire')).to_be_visible()
    verifie(pg.locator('#listeSommaire button').count() == 3, 'sommaire : 3 chapitres')
    pg.click('#listeSommaire button:has-text("Chapitre 3")'); time.sleep(0.3)
    verifie(pg.inner_text('#lChapitre') == 'Chapitre 3', 'saut au chapitre 3')
    verifie(any(x[0] == 'seek' for x in pg.evaluate('window.appels')), 'le lecteur natif saute à la bonne phrase')
    pg.click('#bLire'); time.sleep(0.1)  # pause

    # Vitesse
    pg.locator('#vitesse').fill('1.4'); pg.locator('#vitesse').dispatch_event('change')
    verifie(['rate', 1.4] in pg.evaluate('window.appels'), 'vitesse transmise au lecteur')

    # Reprise après fermeture
    pg.click('#bLire'); time.sleep(0.6); pg.click('#bLire'); time.sleep(1)
    pos_avant = pg.inner_text('#lPos').split()[1]
    pg.reload()
    expect(pg.locator('#reprendre')).to_be_visible()
    verifie(True, 'accueil : carte « Reprendre » après redémarrage')
    verifie(pg.input_value('#vitesse') == '1.4', 'vitesse conservée')
    pg.click('#rBouton')
    expect(pg.locator('#vLecteur')).to_be_visible()
    time.sleep(0.1)
    a = pg.evaluate('window.appels')
    verifie(a and a[0][0] == 'start' and a[0][3] == int(pos_avant) - 1, f'reprise à la bonne phrase ({pos_avant}) : {a[:1]}')
    pg.click('#bLire'); time.sleep(0.1)

    # EPUB espagnol
    pg.click('#retour')
    pg.set_input_files('#fichier', os.path.join(FX, 'viaje-es.epub'))
    expect(pg.locator('#titreBarre')).to_have_text('El Viaje', timeout=10000)
    pg.click('#bLire'); time.sleep(0.2)
    verifie(pg.evaluate('window.appels')[-1][1] == 'es-ES', 'EPUB espagnol lu avec la voix espagnole')
    pg.click('#bLire')

    # PDF
    pg.click('#retour')
    pg.set_input_files('#fichier', os.path.join(FX, 'rapport.pdf'))
    expect(pg.locator('#titreBarre')).to_have_text('Rapport de test', timeout=20000)
    texte = pg.evaluate("(async () => { const m = await import('./lib/biblio.js'); const l = await m.lister(); const d = await m.ouvrir(l.find(x => x.type === 'pdf').id); return d; })()")
    tout = ' '.join(texte['phrases'])
    verifie('Rapport annuel' not in tout and 'Page 1 / 4' not in tout, 'PDF : en-têtes et numéros de page retirés')
    verifie('paragraphe complet' in tout, 'PDF : mot coupé recollé')
    verifie([c['titre'] for c in texte['chapitres']] == ['Première partie', 'Deuxième partie'], 'PDF : sommaire tiré des signets')

    # PDF scanné
    pg.click('#retour')
    pg.set_input_files('#fichier', os.path.join(FX, 'scan.pdf'))
    expect(pg.locator('#message')).to_contain_text('scanné', timeout=20000)
    verifie(True, 'PDF scanné : message clair')

    # Doublon
    pg.set_input_files('#fichier', os.path.join(FX, 'voyage-fr.epub'))
    expect(pg.locator('#message')).to_contain_text('déjà')
    expect(pg.locator('#titreBarre')).to_have_text('Le Voyage')
    verifie(True, 'doublon détecté et document existant ouvert')
    pg.click('#retour')

    # Suppression
    expect(pg.locator('.doc')).to_have_count(3)
    n = 3
    pg.locator('.doc .suppr').last.click(); pg.locator('.doc .suppr').last.click(); time.sleep(0.3)
    verifie(pg.locator('.doc').count() == n - 1, 'suppression avec confirmation')

    # Fichier partagé depuis une autre appli (Gmail, Drive…)
    import base64
    b64 = base64.b64encode(open(os.path.join(FX, 'viaje-es.epub'), 'rb').read()).decode()
    pg.evaluate("(d) => window.envoyerFichier({ nom: 'piece-jointe.epub', type: 'application/epub+zip', donnees: d })", b64)
    expect(pg.locator('#titreBarre')).to_have_text('El Viaje', timeout=10000)
    verifie(True, 'fichier partagé : ajouté et ouvert')
    pg.click('#retour')

    # Réglages
    pg.click('#reglages')
    verifie(pg.inner_text('#iMoteur') == 'SherpaTTS', 'réglages : moteur vocal affiché')
    pg.screenshot(path='/tmp/reglages.png')
    pg.click('#retour'); pg.screenshot(path='/tmp/accueil.png')
    pg.locator('.doc .ouvrir').first.click(); time.sleep(0.3); pg.screenshot(path='/tmp/lecteur.png')
    pg.click('#bSommaire'); pg.screenshot(path='/tmp/sommaire.png')
    verifie(not erreurs, 'aucune erreur console : ' + '; '.join(erreurs[:3]))

    # Ajout de plusieurs fichiers d'un coup (bibliothèque vidée d'abord)
    pg.evaluate("indexedDB.deleteDatabase('liseuse')"); pg.reload()
    expect(pg.locator('#vide')).to_be_visible()
    pg.set_input_files('#fichier', [os.path.join(FX, f) for f in ['voyage-fr.epub', 'viaje-es.epub', 'rapport.pdf', 'scan.pdf']])
    expect(pg.locator('#message')).to_contain_text('3 ajoutés', timeout=30000)
    verifie('1 illisible' in pg.inner_text('#message'), 'import multiple : bilan (3 ajoutés, 1 illisible)')
    verifie(pg.is_visible('#vAccueil') and pg.locator('.doc').count() == 3, 'import multiple : on reste sur la bibliothèque, 3 documents')
    pg.set_input_files('#fichier', [os.path.join(FX, f) for f in ['voyage-fr.epub', 'viaje-es.epub']])
    expect(pg.locator('#message')).to_contain_text('2 déjà', timeout=10000)
    verifie(pg.locator('.doc').count() == 3, 'import multiple : doublons signalés, rien d’ajouté')

    # Partage de plusieurs fichiers
    pg.evaluate("indexedDB.deleteDatabase('liseuse')"); pg.reload()
    expect(pg.locator('#vide')).to_be_visible()
    b1 = base64.b64encode(open(os.path.join(FX, 'voyage-fr.epub'), 'rb').read()).decode()
    b2 = base64.b64encode(open(os.path.join(FX, 'rapport.pdf'), 'rb').read()).decode()
    pg.evaluate("([a, b]) => window.envoyerFichier({ nom: 'a.epub', type: 'application/epub+zip', donnees: a }, { nom: 'b.pdf', type: 'application/pdf', donnees: b })", [b1, b2])
    expect(pg.locator('#message')).to_contain_text('2 ajoutés', timeout=30000)
    verifie(pg.locator('.doc').count() == 2, 'partage multiple : 2 documents ajoutés')

    # Mise à jour : version plus récente publiée
    pg.route('https://api.github.com/repos/ChrisSorbadere/liseuse/releases/latest', lambda r: r.fulfill(json={'tag_name': 'v0.9.0-b99', 'name': 'Liseuse 0.9.0 (build 99)', 'assets': [{'name': 'Liseuse-0.9.0-b99.apk', 'browser_download_url': 'https://github.com/x/Liseuse-0.9.0-b99.apk'}]}))
    pg.click('#reglages'); pg.click('#bMaj')
    expect(pg.locator('#majEtat')).to_contain_text('0.9.0', timeout=10000)
    verifie(pg.is_visible('#bTelecharger'), 'mise à jour disponible : bouton de téléchargement')
    pg.click('#retour')
    verifie(pg.is_visible('#bandeauMaj'), 'mise à jour disponible : bandeau sur l’accueil')
    pg.click('#reglages')
    pg.unroute('https://api.github.com/repos/ChrisSorbadere/liseuse/releases/latest')
    pg.route('https://api.github.com/repos/ChrisSorbadere/liseuse/releases/latest', lambda r: r.fulfill(json={'tag_name': 'v0.0.1-b1', 'assets': []}))
    pg.click('#bMaj')
    expect(pg.locator('#majEtat')).to_contain_text('à jour', timeout=10000)
    verifie(not pg.is_visible('#bTelecharger'), 'déjà à jour : message, pas de bouton')
    pg.screenshot(path='/tmp/maj.png')
    b.close()
print(f'OK — {ok} vérifications')
