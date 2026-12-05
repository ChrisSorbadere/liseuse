import os
# T1 — Sonde : la voix se charge, génère et enchaîne les phrases sans coupure.
import sys, time
from playwright.sync_api import sync_playwright
voice = sys.argv[1] if len(sys.argv) > 1 else 'fr_FR-siwis-medium'
with sync_playwright() as p:
    b = p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required'], proxy={'server': os.environ['HTTPS_PROXY'], 'bypass': 'localhost,127.0.0.1'})
    pg = b.new_page(viewport={'width': 390, 'height': 844})
    errs = []
    pg.on('console', lambda m: m.type == 'error' and errs.append(m.text))
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('requestfailed', lambda r: print('FAIL', r.url[:100], r.failure, flush=True))
    pg.on('response', lambda r: r.status >= 300 and print('HTTP', r.status, r.url[:100], flush=True))
    pg.goto('http://localhost:8765/sonde/')
    pg.wait_for_function('self.crossOriginIsolated', timeout=20000)
    print('isolated:', pg.inner_text('#coreInfo'))
    pg.select_option('#voice', voice)
    pg.click('#load')
    pg.wait_for_function("!document.getElementById('play').disabled", timeout=300000)
    pg.click('#play')
    time.sleep(40)
    stats = pg.evaluate("Object.fromEntries([...document.querySelectorAll('.stats span')].reduce((a,s,i,arr)=>i%2?a:[...a,[s.textContent,arr[i+1].textContent]],[]))")
    print(stats)
    print('log:', pg.inner_text('#log')[:600])
    print('errors:', errs[:5])
    pg.screenshot(path='/tmp/sonde.png')
    count = int(stats['Phrases lues'])
    assert count >= 3, 'pas assez de phrases lues'
    assert not [e for e in errs if 'Erreur' in e or 'Error' in e], errs
    b.close()
    print('OK')
