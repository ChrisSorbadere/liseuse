// Images des livres : réduites et converties en JPEG (texte « data: »), pour tenir dans la bibliothèque et la sauvegarde.
export const DATA_IMAGE = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/;

function dessiner(source, l, h, max, qualite) {
  const k = Math.min(1, max.l / l, max.h / h);
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(l * k)); c.height = Math.max(1, Math.round(h * k));
  const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); // fond des images transparentes
  x.imageSmoothingQuality = 'high';
  x.drawImage(source, 0, 0, c.width, c.height);
  return { src: c.toDataURL('image/jpeg', qualite), l: c.width, h: c.height };
}

async function reduire({ octets, type }, max, qualite) {
  const url = URL.createObjectURL(new Blob([octets], { type }));
  try {
    const im = new Image();
    im.src = url;
    await im.decode();
    return dessiner(im, im.naturalWidth, im.naturalHeight, max, qualite);
  } finally { URL.revokeObjectURL(url); }
}

const COUV = { l: 320, h: 480 }, ILLUS = { l: 1000, h: 1400 };

// Convertit la couverture et les illustrations d'un EPUB. Une image illisible est simplement ignorée.
export async function preparerImages(lu, doc) {
  let couverture = '';
  const fichiers = {};
  if (lu.couverture) { try { couverture = (await reduire(lu.fichiers.get(lu.couverture), COUV, 0.82)).src; } catch { /* sans couverture */ } }
  for (const src of new Set(doc.images.map((i) => i.src))) {
    try {
      const r = await reduire(lu.fichiers.get(src), ILLUS, 0.8);
      if (r.l >= 40 && r.h >= 40) fichiers[src] = r; // filets et petits ornements ignorés
    } catch { /* image illisible */ }
  }
  doc.images = doc.images.filter((i) => fichiers[i.src]);
  return { couverture, fichiers };
}

// Couverture d'un PDF : sa première page
export async function vignettePdf(page) {
  const v = page.getViewport({ scale: 1 });
  const vue = page.getViewport({ scale: Math.min(COUV.l / v.width, COUV.h / v.height) });
  const c = document.createElement('canvas');
  c.width = Math.round(vue.width); c.height = Math.round(vue.height);
  await page.render({ canvas: c, canvasContext: c.getContext('2d'), viewport: vue }).promise;
  return dessiner(c, c.width, c.height, COUV, 0.82).src;
}
