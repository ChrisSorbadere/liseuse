# T15 — mode Lire : bascule Écouter/Lire, pages, réglages, position partagée avec la voix.
import os, time, re
from playwright.sync_api import sync_playwright, expect

BASE = 'http://localhost:8765/app/'
FX = os.path.join(os.path.dirname(__file__), 'fixtures')
FAUX = open(os.path.join(os.path.dirname(__file__), 't06-appli.py'), encoding='utf-8').read().split('FAUX = """')[1].split('"""')[0]
ok = 0
def verifie(cond, msg):
    global ok
    if not cond: raise AssertionError(msg)
    ok += 1; print('  ✓', msg)

def pied(pg):
    t = pg.inner_text('#lpNum')
    m = re.match(r'(\d+) / (\d+)', t)
    return (int(m.group(1)), int(m.group(2))) if m else (None, None)

def chrome(pg):
    if not pg.evaluate("document.getElementById('vLire').classList.contains('chrome')"):
        pg.mouse.click(195, 420); time.sleep(0.3)

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, has_touch=True)
    ctx.add_init_script(FAUX)
    pg = ctx.new_page()
    erreurs = []
    pg.on('pageerror', lambda e: erreurs.append(str(e)))
    pg.on('console', lambda m: m.type == 'error' and erreurs.append(m.text))
    pg.route('https://api.github.com/**', lambda r: r.fulfill(json={'tag_name': 'v0.0.1-b1', 'assets': []}))
    pg.goto(BASE)
    pg.set_input_files('#fichier', os.path.join(FX, 'roman-fr.epub'))
    expect(pg.locator('#vLecteur')).to_be_visible(timeout=10000)
    verifie(pg.is_visible('#vLecteur .bascule'), 'écran Écouter : bascule Écouter / Lire visible')

    # Passage en mode Lire
    pg.click('#vLecteur .bascule [data-mode="lecture"]')
    expect(pg.locator('#vLire')).to_be_visible()
    verifie(not pg.is_visible('.barre'), 'mode Lire plein écran (barre de l’appli masquée)')
    time.sleep(0.5)
    page_, total = pied(pg)
    verifie(page_ == 1 and total > 2, f'chapitre découpé en pages ({total})')
    verifie(pg.locator('#lFlux .l-tete h2').inner_text() == 'Chapitre 1', 'titre du chapitre mis en forme (sans doublon)')
    verifie(pg.locator('#lFlux p').count() >= 20, 'paragraphes du livre conservés')
    pg.screenshot(path='/tmp/lire-chrome.png')
    time.sleep(2.8)
    verifie(not pg.evaluate("document.getElementById('vLire').classList.contains('chrome')"), 'barres d’outils masquées après quelques secondes')
    pg.screenshot(path='/tmp/lire-papier.png')

    # Tourner les pages : toucher à droite, à gauche, balayer
    pg.mouse.click(360, 420); time.sleep(0.4)
    verifie(pied(pg)[0] == 2, 'toucher à droite : page suivante')
    pg.mouse.click(30, 420); time.sleep(0.4)
    verifie(pied(pg)[0] == 1, 'toucher à gauche : page précédente')
    pg.mouse.move(330, 400); pg.mouse.down(); pg.mouse.move(80, 410, steps=6); pg.mouse.up(); time.sleep(0.4)
    verifie(pied(pg)[0] == 2, 'balayage vers la gauche : page suivante')
    # La première phrase visible est vraiment dans la page
    vis = pg.evaluate("""() => { const c = document.getElementById('lCadre').getBoundingClientRect();
      return [...document.querySelectorAll('#lFlux span[data-i]')].filter(s => { const r = s.getClientRects()[0]; return r && r.left >= c.left - 1 && r.left < c.right; }).map(s => +s.dataset.i)[0]; }""")
    time.sleep(1)
    pos = pg.evaluate("(async () => { const m = await import('./lib/biblio.js'); const l = await m.lister(); return [l[0].position, l[0].posSource, l[0].mode]; })()")
    verifie(pos[0] == vis and pos[1] == 'lecture' and pos[2] == 'lecture', f'position mémorisée = 1re phrase de la page ({pos})')

    # Fin de chapitre → chapitre suivant
    total = pied(pg)[1]
    for _ in range(total - 2): pg.keyboard.press('ArrowRight')
    time.sleep(0.4)
    verifie(pied(pg)[0] == total, 'dernière page du chapitre')
    pg.keyboard.press('ArrowRight'); time.sleep(0.4)
    verifie(pg.inner_text('#lpChap') == 'Chapitre 2' and pied(pg)[0] == 1, 'page suivante en fin de chapitre : chapitre 2')
    pg.keyboard.press('ArrowLeft'); time.sleep(0.4)
    verifie(pg.inner_text('#lpChap') == 'Chapitre 1' and pied(pg)[0] == pied(pg)[1], 'retour : dernière page du chapitre 1')
    pg.keyboard.press('ArrowRight'); time.sleep(0.3)

    # Barres d'outils et réglages
    pg.mouse.click(195, 420); time.sleep(0.3)
    verifie(pg.evaluate("document.getElementById('vLire').classList.contains('chrome')"), 'toucher au centre : barres d’outils')
    pg.click('#lAa')
    expect(pg.locator('#lReglages')).to_be_visible()
    pg.screenshot(path='/tmp/lire-reglages.png')
    pos_avant = pg.evaluate("""() => { const c = document.getElementById('lCadre').getBoundingClientRect();
      return [...document.querySelectorAll('#lFlux span[data-i]')].filter(s => { const r = s.getClientRects(); return [...r].some(x => x.left >= c.left - 1 && x.left < c.right); }).map(s => +s.dataset.i); }""")[0]
    pg.click('#lrTheme [data-v="nuit"]')
    verifie(pg.get_attribute('#vLire', 'data-theme') == 'nuit', 'thème Nuit appliqué')
    n1 = pied(pg)[1]
    pg.click('#lrPlus'); pg.click('#lrPlus'); pg.click('#lrPlus'); time.sleep(0.3)
    verifie(pied(pg)[1] > n1, f'texte plus grand : plus de pages ({n1} → {pied(pg)[1]})')
    spans = pg.evaluate("""() => { const c = document.getElementById('lCadre').getBoundingClientRect();
      return [...document.querySelectorAll('#lFlux span[data-i]')].filter(s => { const r = s.getClientRects(); return [...r].some(x => x.left >= c.left - 1 && x.left < c.right); }).map(s => +s.dataset.i); }""")
    verifie(pos_avant in spans, f'après changement de taille, la phrase lue reste à l’écran ({pos_avant})')
    pg.click('#lrMise [data-v="continu"]'); time.sleep(0.3)
    verifie(pg.get_attribute('#vLire', 'data-mise') == 'continu', 'défilement continu')
    pg.keyboard.press('Escape')
    pg.mouse.click(195, 200); time.sleep(0.3)
    pg.screenshot(path='/tmp/lire-nuit-continu.png')
    pg.mouse.click(195, 420); time.sleep(0.3)
    pg.click('#lAa'); pg.click('#lrMise [data-v="pages"]'); pg.click('#lrTheme [data-v="papier"]')
    for _ in range(3): pg.click('#lrMoins')
    pg.reload()
    expect(pg.locator('#vLire')).to_be_visible(timeout=10000) if pg.is_visible('#vLire') else None
    verifie(pg.evaluate("JSON.parse(localStorage.getItem('lecture-reglages')).theme") == 'papier', 'réglages d’affichage conservés')

    # Reprise : l'accueil propose de reprendre la lecture
    expect(pg.locator('#reprendre')).to_be_visible()
    verifie(pg.get_attribute('#rBouton', 'aria-label') == 'Lire la suite' and 'Lire' in pg.inner_text('#rBouton'), 'accueil : bouton principal « Lire » (dernier mode)')
    verifie('Écouter' in pg.inner_text('#rAutre'), 'accueil : raccourci vers l’autre mode')
    pg.screenshot(path='/tmp/accueil-reprendre.png')
    pos_lue = pg.evaluate("(async () => { const m = await import('./lib/biblio.js'); return (await m.lister())[0].position; })()")
    pg.click('#rBouton')
    expect(pg.locator('#vLire')).to_be_visible()
    time.sleep(0.4)
    verifie(pg.inner_text('#lpChap') == 'Chapitre 2', 'reprise de la lecture au bon chapitre')

    # Passage à l'écoute à la même phrase
    chrome(pg)
    pg.click('#lBas .bascule [data-mode="ecoute"]')
    expect(pg.locator('#vLecteur')).to_be_visible()
    verifie(int(pg.get_attribute('#lPos', 'data-phrase')) - 1 == pos_lue, 'Lire → Écouter : même phrase')
    pg.click('#bLire'); time.sleep(0.3)
    a = pg.evaluate('window.appels')
    st = [x for x in a if x[0] == 'start'][-1]
    verifie(st[3] == pos_lue, f'la voix démarre à la phrase lue ({st[3]})')

    # Lire pendant que la voix parle : la phrase dite est surlignée et suivie
    pg.click('#vLecteur .bascule [data-mode="lecture"]'); time.sleep(0.8)
    verifie(pg.locator('#lFlux span.voix').count() == 1, 'mode Lire pendant l’écoute : phrase dite surlignée')
    verifie(pg.is_visible('#laPause'), 'pastille de pause de la voix')
    i1 = int(pg.get_attribute('#lFlux span.voix', 'data-i')); time.sleep(0.6)
    i2 = int(pg.get_attribute('#lFlux span.voix', 'data-i'))
    verifie(i2 > i1, 'le surlignage suit la voix')
    pg.keyboard.press('ArrowRight'); time.sleep(0.3)
    verifie(pg.is_visible('#laSuivre'), 'page tournée à la main : bouton « Suivre la voix »')
    pg.click('#laSuivre'); time.sleep(0.4)
    verifie(not pg.is_visible('#laSuivre'), 'on revient à la voix')
    pg.screenshot(path='/tmp/lire-voix.png')
    pg.click('#laPause'); time.sleep(0.3)
    verifie(not pg.is_visible('#lAudio'), 'pause : pastille masquée')

    # Sommaire depuis le mode Lire
    chrome(pg)
    pg.click('#lSommaire')
    pg.click('#listeSommaire button:has-text("Chapitre 4")'); time.sleep(0.4)
    verifie(pg.inner_text('#lpChap') == 'Chapitre 4' and pg.is_visible('#vLire'), 'sommaire : saut au chapitre 4 en restant en mode Lire')
    n = pied(pg)[1]
    for _ in range(n + 1): pg.keyboard.press('ArrowRight')
    time.sleep(1.2)
    verifie(pg.is_visible('#lFlux .l-fin'), 'fin du livre : mention « Fin »')
    pg.click('#lpNum', force=True) if False else None
    chrome(pg); pg.click('#lRetour')
    expect(pg.locator('#vAccueil')).to_be_visible()
    expect(pg.locator('.doc').first).to_contain_text('terminé')
    verifie(True, 'livre marqué terminé')

    # Ancien document (sans paragraphes enregistrés) : regroupement approché, pas d'erreur
    pg.evaluate("""(async () => { const r = indexedDB.open('liseuse', 1); await new Promise(ok => r.onsuccess = ok);
      const t = r.result.transaction('contenu', 'readwrite'); const s = t.objectStore('contenu');
      const g = s.getAll(); await new Promise(ok => g.onsuccess = ok); for (const c of g.result) { delete c.paragraphes; s.put(c); }
      await new Promise(ok => t.oncomplete = ok); })()""")
    pg.reload()
    pg.locator('.doc .ouvrir').first.click(); time.sleep(0.6)
    verifie(pg.is_visible('#vLire') and pg.locator('#lFlux p').count() > 5, 'ancien document : affiché en paragraphes approchés')

    # Écran étroit et large
    pg.set_viewport_size({'width': 360, 'height': 740}); time.sleep(0.5)
    larg = pg.evaluate("document.documentElement.scrollWidth")
    verifie(larg <= 360, 'rien ne déborde en 360 px')
    pg.set_viewport_size({'width': 800, 'height': 1000}); time.sleep(0.5)
    pg.screenshot(path='/tmp/lire-tablette.png')
    verifie(not erreurs, 'aucune erreur console : ' + '; '.join(erreurs[:3]))
    b.close()
print(f'OK — {ok} vérifications')
