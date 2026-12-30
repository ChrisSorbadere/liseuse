// T4 — lecture d'un EPUB : titre, langue, chapitres (table des matières), texte
import { test } from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import { DOMParser } from 'linkedom';
import { lireEpub } from '../app/lib/epub.js';

async function fabriquerEpub({ ncx = false } = {}) {
  const z = new JSZip();
  z.file('mimetype', 'application/epub+zip');
  z.file('META-INF/container.xml', `<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`);
  z.file('OEBPS/content.opf', `<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>Le Voyage</dc:title><dc:creator>Jeanne Auteur</dc:creator><dc:language>fr</dc:language></metadata>
<manifest>${ncx ? '<item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>' : '<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>'}<item id="c0" href="texte/couv.xhtml" media-type="application/xhtml+xml"/><item id="c1" href="texte/ch1.xhtml" media-type="application/xhtml+xml"/><item id="c2" href="texte/ch2.xhtml" media-type="application/xhtml+xml"/></manifest>
<spine${ncx ? ' toc="ncx"' : ''}><itemref idref="c0"/><itemref idref="c1"/><itemref idref="c2"/></spine></package>`);
  if (ncx) z.file('OEBPS/toc.ncx', `<?xml version="1.0"?><ncx xmlns="http://www.daisy.org/z3986/2005/ncx/"><navMap><navPoint id="n1"><navLabel><text>Premier départ</text></navLabel><content src="texte/ch1.xhtml"/></navPoint><navPoint id="n2"><navLabel><text>Le retour</text></navLabel><content src="texte/ch2.xhtml#debut"/></navPoint></navMap></ncx>`);
  else z.file('OEBPS/nav.xhtml', `<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><body><nav epub:type="toc"><ol><li><a href="texte/ch1.xhtml">Premier départ</a></li><li><a href="texte/ch2.xhtml#debut">Le retour</a></li></ol></nav></body></html>`);
  z.file('OEBPS/texte/couv.xhtml', `<html xmlns="http://www.w3.org/1999/xhtml"><body><img src="c.jpg"/></body></html>`);
  z.file('OEBPS/texte/ch1.xhtml', `<html xmlns="http://www.w3.org/1999/xhtml"><head><title>x</title><style>p{}</style></head><body><h1>Chapitre 1</h1><p>Le bateau quitta le port à l'aube. Personne ne parlait.</p><p>Le vent se leva vers midi.</p></body></html>`);
  z.file('OEBPS/texte/ch2.xhtml', `<html xmlns="http://www.w3.org/1999/xhtml"><body><h1 id="debut">Chapitre 2</h1><p>Ils revinrent un soir d'hiver.<br/>Tout avait changé.</p></body></html>`);
  return z.generateAsync({ type: 'arraybuffer' });
}

for (const ncx of [false, true]) {
  test(`EPUB ${ncx ? '2 (toc.ncx)' : '3 (nav)'}`, async () => {
    const doc = await lireEpub(await fabriquerEpub({ ncx }), { JSZip, DOMParser });
    assert.equal(doc.titre, 'Le Voyage');
    assert.equal(doc.auteur, 'Jeanne Auteur');
    assert.equal(doc.langueDeclaree, 'fr');
    assert.deepEqual(doc.chapitres.map((c) => c.titre), ['Premier départ', 'Le retour']);
    assert.match(doc.chapitres[0].texte, /Chapitre 1\n+Le bateau quitta le port à l'aube\. Personne ne parlait\.\n+Le vent se leva vers midi\./);
    assert.match(doc.chapitres[1].texte, /Ils revinrent un soir d'hiver\.\s*\n\s*Tout avait changé\./);
    assert.ok(!/p\{\}|x\n/.test(doc.chapitres[0].texte), 'pas de style ni de <title>');
  });
}

test('fichier qui n’est pas un EPUB → erreur claire', async () => {
  await assert.rejects(lireEpub(new TextEncoder().encode('pas un zip').buffer, { JSZip, DOMParser }), /EPUB illisible/);
});

test('italique, gras (balises et classes CSS), images et couverture', async () => {
  const { construireDocument } = await import('../app/lib/document.js');
  const z = await JSZip.loadAsync(await fabriquerEpub());
  const opf = await z.file('OEBPS/content.opf').async('string');
  z.file('OEBPS/content.opf', opf.replace('<item id="c0"', '<item id="s" href="s.css" media-type="text/css"/><item id="k" href="k.jpg" media-type="image/jpeg" properties="cover-image"/><item id="g" href="img/g.png" media-type="image/png"/><item id="c0"'));
  z.file('OEBPS/s.css', '/* x */ .ita, em.z { font-style: italic } span.fort { font-weight:bold; }');
  z.file('OEBPS/k.jpg', 'K'); z.file('OEBPS/img/g.png', 'G');
  z.file('OEBPS/texte/ch1.xhtml', '<html xmlns="http://www.w3.org/1999/xhtml"><body><h1><b>Chapitre 1</b></h1><p>Le   bateau <i>Marie  Rose</i> partit. Un <span class="ita">vent</span> <span class="fort">fort</span> !</p><img src="../img/g.png" alt="Le port"/><p>Vers midi, plus rien.</p></body></html>');
  const lu = await lireEpub(await z.generateAsync({ type: 'arraybuffer' }), { JSZip, DOMParser });
  assert.equal(lu.couverture, 'OEBPS/k.jpg');
  const d = construireDocument(lu, { type: 'epub' });
  const stylise = d.phrases.map((p, i) => (d.styles[i] || []).map(([a, b, f]) => [p.slice(a, b), f]));
  assert.equal(d.phrases[1], 'Le bateau Marie Rose partit.');
  assert.deepEqual(stylise.slice(0, 4), [[], [['Marie Rose', 1]], [['vent', 1], ['fort', 2]], []]);
  assert.deepEqual(d.images, [{ chapitre: 0, avant: 3, src: 'OEBPS/img/g.png', alt: 'Le port' }]);
  assert.ok(lu.fichiers.has('OEBPS/img/g.png'));
});

test('retour à la ligne dans le fichier : ce n’est pas un nouveau paragraphe', async () => {
  const { construireDocument, memeEndroit } = await import('../app/lib/document.js');
  const z = await JSZip.loadAsync(await fabriquerEpub());
  z.file('OEBPS/texte/ch1.xhtml', '<html xmlns="http://www.w3.org/1999/xhtml"><body><h1>Chapitre 1</h1>\n<p>Alice était lasse d’être\n    assise au bord de\n l’eau. Elle se leva.</p>\n</body></html>');
  const d = construireDocument(await lireEpub(await z.generateAsync({ type: 'arraybuffer' }), { JSZip, DOMParser }), { type: 'epub' });
  assert.deepEqual(d.phrases.slice(0, 3), ['Chapitre 1', 'Alice était lasse d’être assise au bord de l’eau.', 'Elle se leva.']);
  assert.equal(memeEndroit(['Chapitre 1', 'Alice était lasse d’être', 'assise au bord de', 'l’eau.', 'Elle se leva.', ...d.phrases.slice(3)], 4, d.phrases), 2);
  assert.equal(memeEndroit(['Chapitre 1', 'Alice était lasse d’être', 'assise au bord de', 'l’eau.', 'Elle se leva.', ...d.phrases.slice(3)], 2, d.phrases), 1);
});
