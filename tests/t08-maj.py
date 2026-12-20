# T16 — mise à jour en direct (sans réinstaller l'APK) et sauvegarde de la bibliothèque.
import os, time, json
from playwright.sync_api import sync_playwright, expect

BASE = 'http://localhost:8765/app/'
FX = os.path.join(os.path.dirname(__file__), 'fixtures')
FAUX = open(os.path.join(os.path.dirname(__file__), 't06-appli.py'), encoding='utf-8').read().split('FAUX = """')[1].split('"""')[0]
VERSION = json.load(open(os.path.join(os.path.dirname(__file__), '..', 'app', 'version.json')))['version']
def faux_maj(build):
    return """window.majAppels = []; window.LISEUSE_FAUX_MAJ = { build: %d, LiveUpdate: {
      async ready() { window.majAppels.push('ready'); },
      async downloadBundle(o) { window.majAppels.push('download:' + o.bundleId + ':' + o.url); },
      async setNextBundle(o) { window.majAppels.push('next:' + o.bundleId); },
      async reload() { window.majAppels.push('reload'); } } };""" % build
ok = 0
def verifie(cond, msg):
    global ok
    if not cond: raise AssertionError(msg)
    ok += 1; print('  ✓', msg)

def page(b, build, publiee, natif=11):
    ctx = b.new_context(viewport={'width': 390, 'height': 844})
    ctx.add_init_script(FAUX); ctx.add_init_script(faux_maj(build))
    pg = ctx.new_page()
    pg.lectures = []
    def vj(r): pg.lectures.append(1); r.fulfill(json={'version': publiee, 'natif': natif}, headers={'Access-Control-Allow-Origin': '*'})
    pg.route('https://raw.githubusercontent.com/ChrisSorbadere/liseuse/main/app/version.json', vj)
    pg.route('https://api.github.com/repos/ChrisSorbadere/liseuse/releases/latest', lambda r: r.fulfill(json={'tag_name': 'v0.9.0-b12', 'assets': [{'name': 'Liseuse-0.9.0-b12.apk', 'browser_download_url': 'https://github.com/x/Liseuse.apk', 'size': 9000000}]}, headers={'Access-Control-Allow-Origin': '*'}))
    return ctx, pg

with sync_playwright() as p:
    b = p.chromium.launch()

    # 1. Rien touché : la nouvelle version s'applique toute seule
    ctx, pg = page(b, 11, '9.9.9')
    pg.goto(BASE); pg.wait_for_timeout(6500)
    a = pg.evaluate('window.majAppels')
    verifie('ready' in a, 'LiveUpdate.ready() appelé au démarrage')
    verifie(any(x.startswith('download:9.9.9:https://github.com/ChrisSorbadere/liseuse/releases/download/web-v9.9.9/liseuse-web-9.9.9.zip') for x in a), 'paquet web téléchargé depuis la pré-version web-v9.9.9')
    verifie('next:9.9.9' in a and 'reload' in a, 'rien touché : mise à jour appliquée tout de suite')
    ctx.close()

    # 2. Appli touchée : bandeau « Redémarrer », pas de rechargement forcé
    ctx, pg = page(b, 11, '9.9.9')
    pg.goto(BASE); pg.mouse.click(200, 600); pg.wait_for_timeout(5500)
    expect(pg.locator('#bandeau-maj')).to_contain_text('Redémarrer')
    verifie('reload' not in pg.evaluate('window.majAppels'), 'appli touchée : bandeau « Version 9.9.9 prête · Redémarrer », pas de rechargement')
    pg.screenshot(path='/tmp/maj-bandeau.png')
    pg.click('#bandeau-maj'); pg.wait_for_timeout(300)
    verifie('reload' in pg.evaluate('window.majAppels'), 'bandeau : redémarrage sur la nouvelle version')
    # au plus une recherche par heure au retour dans l'appli
    n = len(pg.lectures)
    pg.evaluate("document.dispatchEvent(new Event('visibilitychange'))"); pg.wait_for_timeout(2000)
    verifie(len(pg.lectures) == n, 'pas de nouvelle recherche avant une heure')
    ctx.close()

    # 3. Déjà à jour : bouton des réglages
    ctx, pg = page(b, 11, VERSION)
    pg.goto(BASE); pg.click('#reglages'); pg.click('#bMaj')
    expect(pg.locator('#majEtat')).to_contain_text('à jour')
    verifie(not pg.is_visible('#bTelecharger') and not pg.is_visible('#bandeau-maj'), 'déjà à jour : message, ni bouton ni bandeau')
    verifie(VERSION in pg.inner_text('#version') and 'build 11' in pg.inner_text('#version'), 'version affichée : ' + pg.inner_text('#version'))
    ctx.close()

    # 4. APK trop ancien pour le paquet : proposer le nouvel APK (jamais automatique)
    ctx, pg = page(b, 10, '9.9.9')
    pg.goto(BASE); pg.wait_for_timeout(6500)
    expect(pg.locator('#bandeau-maj')).to_contain_text('Installer')
    verifie(not any(x.startswith('download') for x in pg.evaluate('window.majAppels')), 'APK trop ancien : bandeau « Installer », rien d’appliqué tout seul')
    pg.click('#reglages'); pg.click('#bMaj')
    expect(pg.locator('#majEtat')).to_contain_text('sauvegarde')
    verifie(True, 'réglages : nouvel APK proposé avec le conseil d’exporter une sauvegarde')
    ctx.close()

    # 5. Sauvegarde puis restauration dans une bibliothèque vide
    ctx, pg = page(b, 11, VERSION)
    pg.goto(BASE)
    pg.set_input_files('#fichier', [os.path.join(FX, 'roman-fr.epub'), os.path.join(FX, 'viaje-es.epub')])
    expect(pg.locator('#message')).to_contain_text('2 ajoutés', timeout=20000)
    pg.locator('.doc .ouvrir:has-text("La Vallée")').click(); pg.wait_for_timeout(400)
    if pg.is_visible('#vLecteur'): pg.click('#vLecteur .bascule [data-mode="lecture"]')
    pg.wait_for_timeout(500)
    for _ in range(4): pg.keyboard.press('ArrowRight')
    pg.wait_for_timeout(1200)
    avant = pg.evaluate("(async () => { const m = await import('./lib/biblio.js'); return (await m.lister()).map(d => [d.titre, d.position, d.mode || 'ecoute']); })()")
    pg.evaluate("document.getElementById('lRetour').click()")
    pg.evaluate("localStorage.setItem('lecture-reglages', JSON.stringify({ theme: 'sepia', taille: 22 }))")
    pg.click('#reglages')
    with pg.expect_download() as dl:
        pg.click('#bExporter')
    chemin = '/tmp/sauvegarde-test.json'
    dl.value.save_as(chemin)
    d = json.load(open(chemin))
    verifie(d['format'] == 'liseuse-sauvegarde' and len(d['documents']) == 2, f'sauvegarde : 2 documents ({os.path.getsize(chemin)//1024} Ko)')
    pg.evaluate("indexedDB.deleteDatabase('liseuse'); localStorage.clear()"); pg.reload()
    expect(pg.locator('#vide')).to_be_visible()
    pg.click('#reglages')
    pg.set_input_files('#fSauvegarde', chemin)
    expect(pg.locator('#message')).to_contain_text('2 documents ajoutés')
    apres = pg.evaluate("(async () => { const m = await import('./lib/biblio.js'); return (await m.lister()).map(d => [d.titre, d.position, d.mode || 'ecoute']); })()")
    verifie(sorted(map(tuple, apres)) == sorted(map(tuple, avant)), f'restauration : mêmes documents, positions et modes ({apres})')
    verifie('sepia' in (pg.evaluate("localStorage.getItem('lecture-reglages')") or ''), 'restauration : réglages d’affichage retrouvés')
    pg.locator('.doc .ouvrir:has-text("La Vallée")').click(); pg.wait_for_timeout(600)
    verifie(pg.is_visible('#vLire') and pg.inner_text('#lpChap') != '', 'document restauré : se rouvre à la bonne place en mode Lire')
    # deuxième restauration : rien en double
    pg.evaluate("document.getElementById('lRetour').click()"); pg.click('#reglages')
    pg.set_input_files('#fSauvegarde', chemin)
    expect(pg.locator('#message')).to_contain_text('déjà tout')
    verifie(True, 'restaurer deux fois : pas de doublon')
    # fichier qui n'est pas une sauvegarde
    open('/tmp/pas-sauvegarde.json', 'w').write('{"x": 1}')
    pg.set_input_files('#fSauvegarde', '/tmp/pas-sauvegarde.json')
    expect(pg.locator('#message')).to_contain_text('pas une sauvegarde')
    verifie(True, 'mauvais fichier : message clair')
    pg.screenshot(path='/tmp/reglages-sauvegarde.png', full_page=True)
    ctx.close()
    b.close()
print(f'OK — {ok} vérifications')
