# v0.7.0 — livre illustré : couverture, saut des pages du début, images, italique, temps restant, « Commencer ici »,
# complément d'un ancien document, sauvegarde et restauration.
import os, io, json, zipfile, tempfile
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright, expect

BASE = 'http://localhost:8765/app/'
FX = os.path.join(os.path.dirname(__file__), 'fixtures')
SORTIE = tempfile.mkdtemp()
FAUX = open(os.path.join(os.path.dirname(__file__), 't06-appli.py'), encoding='utf-8').read().split('FAUX = """')[1].split('"""')[0]
ok = 0
def verifie(cond, msg):
    global ok
    if not cond: raise AssertionError(msg)
    ok += 1; print('  ✓', msg)

def image(l, h, fond, fmt):
    im = Image.new('RGB', (l, h), fond); d = ImageDraw.Draw(im)
    d.ellipse([l * .55, h * .12, l * .8, h * .12 + l * .25], fill='#f1d9a0'); d.rectangle([0, h * .7, l, h], fill='#17313b')
    b = io.BytesIO(); im.save(b, fmt); return b.getvalue()

def epub(chemin):
    P = 'Le vent se levait sur la plaine et les voyageurs pressaient le pas, car la nuit tombait vite en cette saison.'
    ch = [('Couverture', '<img src="k.jpg"/>'), ('Copyright', '<p>© 2026. Tous droits réservés.</p>'), ('Préface', f'<p>{P}</p>' * 8),
          ('La maison du port', f'<h1>La maison du port</h1><p>Elle lisait <em>Les Voix du large</em> sans <b>jamais</b> lever les yeux. {P}</p><img src="g.png" alt="Le port"/>' + f'<p>{P} {P}</p>' * 20),
          ('Le départ', '<h1>Le départ</h1>' + f'<p>{P} {P}</p>' * 20)]
    X = 'xmlns="http://www.w3.org/1999/xhtml"'
    z = zipfile.ZipFile(chemin, 'w')
    z.writestr('mimetype', 'application/epub+zip')
    z.writestr('META-INF/container.xml', '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="c.opf" media-type="application/oebps-package+xml"/></rootfiles></container>')
    z.writestr('c.opf', '<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>Les Voyageurs</dc:title><dc:creator>Jeanne Auteur</dc:creator><dc:language>fr</dc:language><meta name="cover" content="k"/></metadata><manifest><item id="nav" href="nav.xhtml" properties="nav" media-type="application/xhtml+xml"/><item id="k" href="k.jpg" media-type="image/jpeg"/><item id="g" href="g.png" media-type="image/png"/>'
        + ''.join(f'<item id="c{i}" href="c{i}.xhtml" media-type="application/xhtml+xml"/>' for i in range(5)) + '</manifest><spine>' + ''.join(f'<itemref idref="c{i}"/>' for i in range(5)) + '</spine></package>')
    z.writestr('nav.xhtml', f'<html {X} xmlns:epub="http://www.idpf.org/2007/ops"><body><nav epub:type="toc"><ol>' + ''.join(f'<li><a href="c{i}.xhtml">{t}</a></li>' for i, (t, _) in enumerate(ch)) + '</ol></nav></body></html>')
    for i, (_, c) in enumerate(ch): z.writestr(f'c{i}.xhtml', f'<html {X}><body>{c}</body></html>')
    z.writestr('k.jpg', image(600, 900, '#7a4b32', 'JPEG')); z.writestr('g.png', image(1600, 1000, '#a8c3c9', 'PNG')); z.close()

def barres(pg):
    if not pg.evaluate("document.getElementById('vLire').classList.contains('chrome')"): pg.mouse.click(195, 420)
    pg.wait_for_timeout(300)

LIVRE = os.path.join(SORTIE, 'voyageurs.epub'); epub(LIVRE)
META = "(async () => { const m = await import('./lib/biblio.js'); return (await m.lister()).find(d => d.titre === 'Les Voyageurs'); })()"
with sync_playwright() as p:
    b = p.chromium.launch()
    def ouvrir():
        ctx = b.new_context(viewport={'width': 393, 'height': 800}, has_touch=True, device_scale_factor=2, accept_downloads=True)
        ctx.add_init_script(FAUX); pg = ctx.new_page(); pg.erreurs = []
        pg.on('pageerror', lambda e: pg.erreurs.append(str(e))); pg.on('console', lambda m: m.type == 'error' and pg.erreurs.append(m.text))
        pg.route('https://raw.githubusercontent.com/**', lambda r: r.fulfill(json={'version': '0.0.1', 'natif': 0}, headers={'Access-Control-Allow-Origin': '*'}))
        pg.goto(BASE); return pg
    pg = ouvrir()
    pg.set_input_files('#fichier', LIVRE)
    expect(pg.locator('#vLecteur')).to_be_visible(timeout=10000)
    verifie(pg.inner_text('#lChapitre') == 'La maison du port', 'le livre s’ouvre au vrai début (pas à la couverture ni à la préface)')
    verifie('reste' in pg.inner_text('#lPos') and 'phrase' not in pg.inner_text('#lPos') and '0 %' in pg.inner_text('#lPos'), 'temps restant affiché : ' + pg.inner_text('#lPos').replace('\n', ' | '))
    avant = pg.inner_text('#lPos'); pg.locator('#vitesse').fill('2'); pg.locator('#vitesse').dispatch_event('change')
    verifie(pg.inner_text('#lPos') != avant, 'temps restant recalculé quand la vitesse change')
    pg.locator('#vitesse').fill('1'); pg.locator('#vitesse').dispatch_event('change')
    pg.wait_for_timeout(3600); pg.screenshot(path=f'{SORTIE}/1-ecoute.png')

    pg.click('#vLecteur .bascule [data-mode="lecture"]'); pg.wait_for_timeout(3400)
    verifie(pg.locator('#lFlux em').first.inner_text() == 'Les Voix du large' and pg.locator('#lFlux strong').first.inner_text() == 'jamais', 'italique et gras conservés')
    im = pg.evaluate("(() => { const i = document.querySelector('#lFlux figure img'); return [i.complete, i.naturalWidth, i.offsetWidth, i.offsetHeight, document.getElementById('lCadre').clientWidth] })()")
    verifie(im[0] and im[1] == 1000 and im[2] <= im[4] and abs(im[2] / im[3] - 1.6) < .02, f'illustration affichée, réduite, sans déformation {im}')
    pg.screenshot(path=f'{SORTIE}/2-lire.png')
    n = int(pg.inner_text('#lpNum').split(' / ')[1].split(' ')[0])
    for _ in range(n): pg.keyboard.press('ArrowRight'); pg.wait_for_timeout(280)
    verifie(pg.inner_text('#lpChap') == 'Le départ', 'les pages se tournent jusqu’au chapitre suivant')
    pg.wait_for_timeout(1000)

    barres(pg); pg.click('#lSommaire'); pg.wait_for_timeout(200)
    verifie(pg.locator('#listeSommaire .debut').count() == 1, 'sommaire : début du texte signalé')
    pg.screenshot(path=f'{SORTIE}/3-sommaire.png')
    pg.click('text=Commencer ici'); pg.wait_for_timeout(300)
    verifie('Le départ' in pg.locator('#listeSommaire li:has(.debut)').inner_text(), '« Commencer ici » : nouveau début enregistré')
    pg.click('#listeSommaire button:has-text("La maison du port")'); pg.wait_for_timeout(300)
    barres(pg); pg.click('#lSommaire'); pg.click('text=Commencer ici'); pg.wait_for_timeout(300); pg.click('#fermerSommaire')
    for _ in range(4): pg.keyboard.press('ArrowRight'); pg.wait_for_timeout(300)
    pg.wait_for_timeout(1000); barres(pg); pg.click('#lRetour')

    pg.set_input_files('#fichier', [os.path.join(FX, f) for f in ['roman-fr.epub', 'rapport.pdf']])
    expect(pg.locator('#message')).to_contain_text('2 ajoutés', timeout=20000); pg.wait_for_timeout(3800)
    verifie(pg.locator('.doc .couv img').count() == 2 and pg.locator('.doc .couv.sans-image').count() == 1, 'couvertures : EPUB, 1re page du PDF, initiale sinon')
    verifie(pg.is_visible('#rCouv img') and 'reste' in pg.inner_text('#rTotal'), 'carte « En cours » : couverture et temps restant')
    pg.evaluate('window.scrollTo(0,0)'); pg.screenshot(path=f'{SORTIE}/4-accueil.png')

    # Ancien document : le réimporter le complète sans perdre la place
    m1 = pg.evaluate(META)
    pg.evaluate("""(async () => { const r = indexedDB.open('liseuse', 1); await new Promise(o => r.onsuccess = o); const t = r.result.transaction(['meta', 'contenu'], 'readwrite');
      const g = t.objectStore('meta').getAll(); await new Promise(o => g.onsuccess = o); for (const m of g.result) { delete m.format; delete m.couverture; delete m.depart; t.objectStore('meta').put(m); t.objectStore('contenu').delete(m.id + ':images'); } await new Promise(o => t.oncomplete = o); r.result.close(); })()""")
    pg.reload(); pg.wait_for_timeout(400)
    verifie(pg.locator('.doc').count() == 3 and pg.locator('.doc .couv.sans-image').count() == 3, 'anciens documents : toujours affichés')
    pg.set_input_files('#fichier', LIVRE); expect(pg.locator('#message')).to_contain_text('Complété')
    pg.wait_for_timeout(300); m2 = pg.evaluate(META)
    verifie(m2['position'] == m1['position'] and m2['couverture'] and m2['format'] == 2, f"ancien livre complété, même place ({m2['position']})")

    # Doublons (v0.7.1) : fichier renommé et de taille différente
    import shutil
    autre = os.path.join(SORTIE, 'Les Voyageurs (1).epub'); shutil.copy(LIVRE, autre)
    with zipfile.ZipFile(autre, 'a') as z: z.writestr('note.txt', 'x' * 50)
    pg.set_input_files('#fichier', autre); expect(pg.locator('#message')).to_contain_text('déjà'); pg.wait_for_timeout(300)
    pg.reload(); pg.wait_for_timeout(400)
    verifie(pg.locator('.doc').count() == 3, 'fichier renommé : reconnu, pas de doublon')
    vieillir = """(async ([fini]) => { const r = indexedDB.open('liseuse', 1); await new Promise(o => r.onsuccess = o); const t = r.result.transaction(['meta', 'contenu'], 'readwrite'), M = t.objectStore('meta'), C = t.objectStore('contenu');
      const lire = (q) => new Promise(o => q.onsuccess = () => o(q.result)); const m = (await lire(M.getAll())).find(d => d.titre === 'Les Voyageurs'); const c = await lire(C.get(m.id));
      const v = { ...m, id: 'ancien', titre: 'LES VOYAGEURS', position: 60, ouvert: Date.now() + 1000, mode: 'lecture' }; delete v.format; delete v.couverture; delete v.depart; M.put(v); C.put({ ...c, id: 'ancien', images: undefined, styles: undefined });
      const g = { ...v, id: 'tome2' }; M.put(g); C.put({ ...c, id: 'tome2', phrases: c.phrases.map((p, i) => 'Autre texte ' + i + ' ' + [...p].reverse().join('')) });
      await new Promise(o => t.oncomplete = o); r.result.close(); })"""
    pg.evaluate(vieillir + '([0])'); pg.reload(); expect(pg.locator('#message')).to_contain_text('Doublon réuni'); pg.wait_for_timeout(500)
    l = pg.evaluate("(async () => { const m = await import('./lib/biblio.js'); return (await m.lister()).map(d => [d.id, d.position, !!d.couverture]); })()")
    v = [x for x in l if x[0] == m2['id']][0]
    verifie(len(l) == 4 and v[1] == 60 and v[2] and not any(x[0] == 'ancien' for x in l), f'doublon existant réuni : couverture du nouveau, place de l’ancien {v[1:]}')
    verifie(any(x[0] == 'tome2' for x in l), 'même titre mais texte différent : les deux livres sont gardés')
    pg.evaluate("(async () => { const m = await import('./lib/biblio.js'); await m.supprimer('tome2'); })()"); pg.reload(); pg.wait_for_timeout(500)
    verifie(pg.is_visible('#rCouv img') and pg.inner_text('#rTitre') == 'Les Voyageurs', 'carte « En cours » : couverture du livre réuni')
    pg.screenshot(path=f'{SORTIE}/5-reuni.png')

    # Sauvegarde puis restauration sur un appareil vide
    pg.reload(); pg.click('#reglages')
    with pg.expect_download() as dl: pg.click('#bExporter')
    f = os.path.join(SORTIE, 's.json'); dl.value.save_as(f)
    pg2 = ouvrir(); pg2.click('#reglages'); pg2.set_input_files('#fSauvegarde', f)
    expect(pg2.locator('#message')).to_contain_text('3 document', timeout=10000)
    pg2.locator('.doc:has-text("Les Voyageurs") .ouvrir').click(); pg2.wait_for_timeout(500)
    pg2.evaluate("document.getElementById('vLire').focus()")
    for _ in range(40):
        if pg2.locator('#lFlux figure img').count(): break
        pg2.keyboard.press('ArrowLeft'); pg2.wait_for_timeout(200)
    verifie(pg2.locator('#lFlux figure img').count() == 1 and pg2.locator('#lFlux em').count() >= 1, 'sauvegarde et restauration : images et italique compris')
    verifie(not pg.erreurs and not pg2.erreurs, 'aucune erreur console ' + '; '.join((pg.erreurs + pg2.erreurs)[:3]))
    b.close()
print(f'OK — {ok} vérifications — captures : {SORTIE}')
