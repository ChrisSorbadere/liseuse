// Temps d'écoute ou de lecture restant, d'après la longueur du texte.
// La vitesse réelle de la voix est mesurée pendant l'écoute, puis retenue pour chaque langue.
const VOIX_DEFAUT = 15; // caractères par seconde à 1,0×
const YEUX = 20;        // lecture silencieuse
const cumuls = new WeakMap();

function cumul(phrases) {
  let c = cumuls.get(phrases);
  if (!c) {
    c = new Float64Array(phrases.length + 1);
    for (let i = phrases.length - 1; i >= 0; i--) c[i] = c[i + 1] + phrases[i].length;
    cumuls.set(phrases, c);
  }
  return c;
}
function debits() { try { return JSON.parse(localStorage.getItem('debit-voix') || '{}') || {}; } catch { return {}; } }

export function secondesRestantes(phrases, index, { langue = 'fr', vitesse = 1, mode = 'ecoute' } = {}) {
  const car = cumul(phrases)[Math.max(0, Math.min(index, phrases.length))];
  return car / (mode === 'lecture' ? YEUX : (Number(debits()[langue]) || VOIX_DEFAUT) * vitesse);
}

export function duree(s) {
  const min = Math.round(s / 60);
  if (min < 1) return 'moins d’1 min';
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}`;
}

// Appelé au début de chaque phrase dite ; ignore les sauts, pauses et valeurs invraisemblables.
let precedent = null;
export function mesurer(doc, index, vitesse, maintenant = Date.now()) {
  const p = precedent;
  precedent = { id: doc.id, index, vitesse, t: maintenant };
  if (!p || p.id !== doc.id || index !== p.index + 1 || p.vitesse !== vitesse) return;
  const n = doc.phrases[p.index].length, s = (maintenant - p.t) / 1000;
  const debit = n / s / vitesse;
  if (n < 40 || !(debit > 7 && debit < 28)) return;
  const d = debits();
  d[doc.langue] = Math.round(((Number(d[doc.langue]) || VOIX_DEFAUT) * 0.9 + debit * 0.1) * 100) / 100;
  localStorage.setItem('debit-voix', JSON.stringify(d));
}
export function oublierMesure() { precedent = null; }
