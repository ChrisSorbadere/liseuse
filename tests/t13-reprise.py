# v0.7.3 — reprise : la carte « En cours » montre le dernier livre ouvert, même à 0 % ;
# un livre resté dans les pages d'avant le début (biographie, citation…) se rouvre au vrai début.
import os, zipfile, tempfile
from playwright.sync_api import sync_playwright, expect

BASE = 'http://localhost:8765/app/'
FX = os.path.join(os.path.dirname(__file__), 'fixtures')
FAUX = open(os.path.join(os.path.dirname(__file__), 't06-appli.py'), encoding='utf-8').read().split('FAUX = """')[1].split('"""')[0]
ok = 0
def verifie(cond, msg):
    global ok
    if not cond: raise AssertionError(msg)
    ok += 1; print('  ✓', msg)

def epub(chemin):
    P = 'Le vent se levait sur la plaine et les voyageurs pressaient le pas, car la nuit tombait vite en cette saison.'
    ch = [('BIOGRAPHIE', '<h1>BIOGRAPHIE</h1>' + f'<p>{P}</p>' * 14), (None, '<p>Une citation placée avant le roman.</p><p>UN AUTEUR (<i>Une pièce</i>).</p>'),
          ('I', '<h1>I</h1>' + f'<p>{P} {P}</p>' * 30), ('II', '<h1>II</h1>' + f'<p>{P} {P}</p>' * 30)]
    n = range(len(ch)); X = 'xmlns="http://www.w3.org/1999/xhtml"'
    with zipfile.ZipFile(chemin, 'w') as z:
        z.writestr('META-INF/container.xml', '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="c.opf" media-type="application/oebps-package+xml"/></rootfiles></container>')
        z.writestr('c.opf', '<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="2.0"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>La Plaine</dc:title><dc:creator>Jeanne Auteur</dc:creator><dc:language>fr</dc:language></metadata><manifest><item id="ncx" href="t.ncx" media-type="application/x-dtbncx+xml"/>'
            + ''.join(f'<item id="c{i}" href="c{i}.xhtml" media-type="application/xhtml+xml"/>' for i in n) + '</manifest><spine toc="ncx">' + ''.join(f'<itemref idref="c{i}"/>' for i in n) + '</spine></package>')
        z.writestr('t.ncx', '<?xml version="1.0"?><ncx xmlns="http://www.daisy.org/z3986/2005/ncx/"><navMap>' + ''.join(f'<navPoint><navLabel><text>{t}</text></navLabel><content src="c{i}.xhtml"/></navPoint>' for i, (t, _) in enumerate(ch) if t) + '</navMap></ncx>')
        for i, (_, c) in enumerate(ch): z.writestr(f'c{i}.xhtml', f'<html {X}><body>{c}</body></html>')

LIVRE = os.path.join(tempfile.mkdtemp(), 'plaine.epub'); epub(LIVRE)
META = "(async () => { const m = await import('./lib/biblio.js'); return (await m.lister()).find(d => d.titre === 'La Plaine'); })()"
with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 393, 'height': 800}, has_touch=True)
    ctx.add_init_script(FAUX); pg = ctx.new_page(); erreurs = []
    pg.on('pageerror', lambda e: erreurs.append(str(e)))
    pg.route('https://raw.githubusercontent.com/**', lambda r: r.fulfill(json={'version': '0.0.1', 'natif': 0}, headers={'Access-Control-Allow-Origin': '*'}))
    pg.goto(BASE)
    def retour():
        pg.wait_for_timeout(1000)
        pg.evaluate("document.getElementById(document.getElementById('vLire').hidden ? 'retour' : 'lRetour').click()"); pg.wait_for_timeout(400)

    # Plusieurs livres ajoutés sans être ouverts : rien « en cours »
    pg.set_input_files('#fichier', [LIVRE, os.path.join(FX, 'viaje-es.epub'), os.path.join(FX, 'roman-fr.epub')])
    expect(pg.locator('#message')).to_contain_text('3 ajoutés', timeout=20000); pg.wait_for_timeout(300)
    verifie(not pg.is_visible('#reprendre'), 'livres jamais ouverts : pas de carte « En cours »')

    pg.click('.doc:has-text("La Vallée") .ouvrir'); expect(pg.locator('#vLecteur')).to_be_visible(); pg.click('#bSuiv'); retour()
    verifie(pg.inner_text('#rTitre') == 'La Vallée', 'livre entamé : sur la carte')
    pg.click('.doc:has-text("La Plaine") .ouvrir'); expect(pg.locator('#vLecteur')).to_be_visible(); retour()
    verifie(pg.inner_text('#rTitre') == 'La Plaine' and pg.inner_text('#rPc') == '0 %', 'livre ouvert au tout début : sur la carte, à 0 %')

    # Mode Lire : reculer d'une page mène à la citation d'avant le roman
    pg.click('#rAutre'); pg.wait_for_timeout(600)
    verifie(pg.inner_text('#lpChap') == 'I', 'ouverture au chapitre I')
    pg.keyboard.press('ArrowLeft'); pg.wait_for_timeout(400)
    verifie(pg.inner_text('#lpChap') == 'BIOGRAPHIE', 'page précédente : pages d’avant le début toujours accessibles')
    retour(); m = pg.evaluate(META)
    verifie(0 < m['position'] < m['depart'], 'position enregistrée avant le début')
    pg.click('#rBouton'); pg.wait_for_timeout(600)
    verifie(pg.inner_text('#lpChap') == 'I' and pg.inner_text('#lpNum').startswith('1 / '), 'réouverture : première page du chapitre I')
    pg.keyboard.press('ArrowRight'); pg.wait_for_timeout(400); retour()
    m = pg.evaluate(META); verifie(m['position'] > m['depart'] and pg.inner_text('#rTitre') == 'La Plaine', 'page suivante : même livre sur la carte')
    pg.click('#rBouton'); pg.wait_for_timeout(1200)
    verifie(pg.evaluate(META)['position'] == m['position'], 'livre avancé : la place ne bouge pas')
    retour()

    # Écoute mise en pause dans la biographie : la voix repart elle aussi du vrai début
    pg.click('#rAutre'); expect(pg.locator('#vLecteur')).to_be_visible(); pg.click('#bLire'); pg.wait_for_timeout(300)
    pg.click('#bSommaire'); pg.click('#listeSommaire button:has-text("BIOGRAPHIE")'); pg.wait_for_timeout(200); 
    if pg.get_attribute('#bLire', 'aria-label') == 'Pause': pg.click('#bLire')
    retour(); pg.click('.doc:has-text("La Plaine") .ouvrir'); expect(pg.locator('#vLecteur')).to_be_visible(); pg.wait_for_timeout(300)
    e = pg.evaluate('window.LISEUSE_FAUX_LECTEUR.state()')
    verifie(pg.inner_text('#lChapitre') == 'I' and e['index'] >= m['depart'], f"écoute : reprise au chapitre I, voix comprise (phrase {e['index']})")
    verifie(not erreurs, 'aucune erreur ' + '; '.join(erreurs[:3]))
    b.close()
print(f'OK — {ok} vérifications')
