// Génère les documents de test (EPUB FR/ES).
import JSZip from 'jszip';
import { writeFileSync } from 'node:fs';
async function epub(fichier, { titre, lang, chapitres }) {
  const z = new JSZip();
  z.file('mimetype', 'application/epub+zip');
  z.file('META-INF/container.xml', `<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`);
  const items = chapitres.map((c, i) => `<item id="c${i}" href="c${i}.xhtml" media-type="application/xhtml+xml"/>`).join('');
  const refs = chapitres.map((c, i) => `<itemref idref="c${i}"/>`).join('');
  z.file('OEBPS/content.opf', `<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${titre}</dc:title><dc:creator>Auteur Test</dc:creator>${lang ? `<dc:language>${lang}</dc:language>` : ''}</metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>${items}</manifest><spine>${refs}</spine></package>`);
  z.file('OEBPS/nav.xhtml', `<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><body><nav epub:type="toc"><ol>${chapitres.map((c, i) => `<li><a href="c${i}.xhtml">${c.titre}</a></li>`).join('')}</ol></nav></body></html>`);
  chapitres.forEach((c, i) => z.file(`OEBPS/c${i}.xhtml`, `<html xmlns="http://www.w3.org/1999/xhtml"><body><h1>${c.titre}</h1>${c.paras.map((p) => `<p>${p}</p>`).join('')}</body></html>`));
  writeFileSync(fichier, await z.generateAsync({ type: 'nodebuffer' }));
}
const fr = (n) => Array.from({ length: 4 }, (_, k) => `Dans le chapitre ${n}, le voyageur marche le long de la rivière. Il regarde les arbres et les maisons du village. La journée est belle et le ciel est clair.`);
const es = (n) => Array.from({ length: 4 }, () => `En el capítulo ${n}, el viajero camina por la orilla del río. Mira los árboles y las casas del pueblo. El día es bonito y el cielo está despejado.`);
await epub('tests/fixtures/voyage-fr.epub', { titre: 'Le Voyage', lang: '', chapitres: [1, 2, 3].map((n) => ({ titre: `Chapitre ${n}`, paras: fr(n) })) });
await epub('tests/fixtures/viaje-es.epub', { titre: 'El Viaje', lang: '', chapitres: [1, 2].map((n) => ({ titre: `Capítulo ${n}`, paras: es(n) })) });
// Roman plus long (mode Lire : plusieurs pages par chapitre, dialogues)
const phrasesRoman = [
  'Le matin se levait lentement sur la vallée, et la brume accrochait encore les saules.',
  'Marthe ouvrit la fenêtre de la cuisine, respira l\'odeur de l\'herbe mouillée et sourit sans savoir pourquoi.',
  'Au loin, la cloche de l\'église sonna sept coups, que l\'écho renvoya trois fois contre la colline.',
  'Elle pensa au voyage qu\'elle repoussait depuis l\'hiver, aux lettres restées sans réponse, à la maison de son frère.',
  '— Tu pars aujourd\'hui ? demanda la voisine en passant devant la barrière.',
  '— Peut-être, répondit Marthe. Je n\'ai pas encore décidé.',
  'Le chemin descendait vers la rivière entre deux haies de noisetiers où chantaient des merles.',
  'Elle marcha longtemps, le panier au bras, en comptant les bornes et les fermes endormies.',
];
const para = (n, k) => Array.from({ length: 2 + ((n + k) % 4) }, (_, j) => phrasesRoman[(n * 3 + k + j) % phrasesRoman.length]).join(' ');
await epub('tests/fixtures/roman-fr.epub', { titre: 'La Vallée', lang: 'fr', chapitres: [1, 2, 3, 4].map((n) => ({ titre: `Chapitre ${n}`, paras: Array.from({ length: 28 }, (_, k) => para(n, k)) })) });
console.log('EPUB ok');
