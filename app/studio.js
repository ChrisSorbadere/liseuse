// Liseuse — éléments visuels du style « Studio » : forme d'onde, cadran de vitesse, chiffres.

export function romain(n) {
  if (!Number.isInteger(n) || n < 1 || n > 3999) return String(n);
  const t = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
  let s = '';
  for (const [v, r] of t) while (n >= v) { s += r; n -= v; }
  return s;
}

// 1284 → « 01 284 » (compteur à 5 chiffres, espace fine entre milliers)
export function compteur(n) {
  const s = String(Math.max(0, Math.round(n))).padStart(5, '0');
  return s.slice(0, -3) + '\u202f' + s.slice(-3);
}

// Forme d'onde : une barre par groupe de phrases, hauteur = longueur moyenne des phrases du groupe.
// Le dessin dépend du texte du livre : chaque document a sa propre « signature ».
export function onde(el, phrases, cle, nb) {
  if (el.dataset.cle !== cle) {
    el.dataset.cle = cle;
    el.textContent = '';
    const n = Math.max(1, Math.min(nb, phrases.length));
    const moy = [];
    for (let k = 0; k < n; k++) {
      const a = Math.floor((k * phrases.length) / n), b = Math.max(a + 1, Math.floor(((k + 1) * phrases.length) / n));
      let somme = 0;
      for (let i = a; i < b; i++) somme += phrases[i].length;
      moy.push(somme / (b - a));
    }
    const min = Math.min(...moy), max = Math.max(...moy);
    for (const m of moy) {
      const i = document.createElement('i');
      i.style.height = (max > min ? 18 + 82 * ((m - min) / (max - min)) : 55) + '%';
      el.append(i);
    }
  }
  return {
    avancer(fraction) {
      const barres = el.children, lim = Math.round(Math.max(0, Math.min(1, fraction)) * barres.length);
      for (let k = 0; k < barres.length; k++) barres[k].classList.toggle('on', k < lim);
    },
  };
}

// Cadran de vitesse : 0,6× à 2,0×, un cran par 0,1. Tourner le doigt autour du cadran règle la vitesse ;
// le curseur caché (#vitesse) reste la source de vérité (clavier, lecteurs d'écran, tests).
const MIN = 0.6, MAX = 2, PAS = 0.1, DEBUT = -135, FIN = 135;
const crans = Math.round((MAX - MIN) / PAS);
const angleDe = (v) => DEBUT + ((v - MIN) / (MAX - MIN)) * (FIN - DEBUT);

export function cadran({ zone, graduations, aiguille, curseur }) {
  const ns = 'http://www.w3.org/2000/svg';
  for (let k = 0; k <= crans; k++) {
    const l = document.createElementNS(ns, 'line');
    l.setAttribute('x1', 75); l.setAttribute('y1', 8); l.setAttribute('x2', 75); l.setAttribute('y2', k % 2 === 0 ? 17 : 13);
    l.setAttribute('stroke-width', 2);
    l.setAttribute('transform', `rotate(${DEBUT + (k * (FIN - DEBUT)) / crans} 75 75)`);
    graduations.append(l);
  }
  function montrer(v) {
    aiguille.setAttribute('transform', `rotate(${angleDe(v)} 75 75)`);
    [...graduations.children].forEach((l, k) => l.setAttribute('stroke', MIN + k * PAS <= v + 1e-6 ? '#d9a84e' : '#4a5057'));
  }
  function valeurDuPoint(e) {
    const r = zone.getBoundingClientRect();
    const x = e.clientX - (r.left + r.width / 2), y = e.clientY - (r.top + r.height / 2);
    let a = (Math.atan2(x, -y) * 180) / Math.PI; // 0° en haut, sens horaire
    a = Math.max(DEBUT, Math.min(FIN, a));
    const v = MIN + Math.round(((a - DEBUT) / (FIN - DEBUT)) * crans) * PAS;
    return Math.round(v * 10) / 10;
  }
  let actif = false;
  const regler = (e) => {
    const v = valeurDuPoint(e);
    if (Number(curseur.value) !== v) { curseur.value = v; curseur.dispatchEvent(new Event('input')); }
  };
  zone.addEventListener('pointerdown', (e) => { actif = true; zone.setPointerCapture(e.pointerId); regler(e); });
  zone.addEventListener('pointermove', (e) => { if (actif) regler(e); });
  const finir = () => { if (!actif) return; actif = false; curseur.dispatchEvent(new Event('change')); };
  zone.addEventListener('pointerup', finir);
  zone.addEventListener('pointercancel', finir);
  curseur.addEventListener('input', () => montrer(Number(curseur.value)));
  montrer(Number(curseur.value));
  return { montrer };
}
