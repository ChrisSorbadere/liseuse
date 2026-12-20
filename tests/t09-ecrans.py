# T17 — l'écran d'écoute tient dans le téléphone : commandes toujours visibles, rien ne déborde,
# y compris avec le texte agrandi dans les réglages d'Android (simulé par une taille de police de base plus grande).
import os
from playwright.sync_api import sync_playwright, expect

BASE = 'http://localhost:8765/app/'
FX = os.path.join(os.path.dirname(__file__), 'fixtures')
FAUX = open(os.path.join(os.path.dirname(__file__), 't06-appli.py'), encoding='utf-8').read().split('FAUX = """')[1].split('"""')[0]
ok = 0
def verifie(cond, msg):
    global ok
    if not cond: raise AssertionError(msg)
    ok += 1; print('  ✓', msg)

CAS = [('realme, texte agrandi 130 %', 393, 800, 130), ('realme, texte normal', 393, 800, 100), ('petit écran 360×640, texte 115 %', 360, 640, 115), ('grand écran 412×915', 412, 915, 100)]
with sync_playwright() as p:
    b = p.chromium.launch()
    for nom, w, h, zoom in CAS:
        ctx = b.new_context(viewport={'width': w, 'height': h}, has_touch=True)
        ctx.add_init_script(FAUX)
        ctx.add_init_script(f"document.addEventListener('DOMContentLoaded', () => {{ const s = document.createElement('style'); s.textContent = 'html {{ font-size: {zoom}% }}'; document.head.append(s); }});")
        pg = ctx.new_page()
        pg.route('https://raw.githubusercontent.com/**', lambda r: r.fulfill(json={'version': '0.0.1', 'natif': 0}, headers={'Access-Control-Allow-Origin': '*'}))
        pg.goto(BASE)
        pg.set_input_files('#fichier', os.path.join(FX, 'roman-fr.epub'))
        expect(pg.locator('#vLecteur')).to_be_visible(timeout=10000)
        pg.wait_for_timeout(400)
        hors = pg.evaluate("""() => ['#bPrec', '#bLire', '#bSuiv', '#cadran', '#lOnde', '#lPos'].filter(s => {
            const r = document.querySelector(s).getBoundingClientRect();
            return r.left < 0 || r.top < 0 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5; })""")
        verifie(not hors, f'{nom} : commandes visibles sans faire défiler {hors}')
        verifie(pg.evaluate('document.documentElement.scrollWidth') <= w, f'{nom} : rien ne déborde sur le côté')
        pg.screenshot(path=f'/tmp/ecoute-{w}-{zoom}.png')
        pg.click('#retour'); pg.wait_for_timeout(300)
        verifie(pg.evaluate('document.documentElement.scrollWidth') <= w, f'{nom} : accueil sans débordement')
        ctx.close()
    b.close()
print(f'OK — {ok} vérifications')
