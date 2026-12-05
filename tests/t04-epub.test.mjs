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
