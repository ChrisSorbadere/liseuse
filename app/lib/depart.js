// Où commence vraiment le texte d'un livre : saute couverture, copyright, dédicace, préface, sommaire…
// Prudence : on ne saute que des chapitres du tout début, reconnus par leur titre, et on s'arrête au premier inconnu.
const SEUL = /^(la )?(couverture|premi[eè]re de couverture|quatri[eè]me de couverture|page de titre|titre|faux[- ]titre|copyright|cr[eé]dits|colophon|mentions l[eé]gales|frontispice|d[eé]dicace|[eé]pigraphe|exergue|citation|remerciements|sommaire|index|table|table des (mati[eè]res|chapitres|illustrations)|pr[eé]sentation|r[eé]sum[eé]|avertissement|avant[- ]propos|biographie|bibliographie|ours|l['’]auteur|cubierta|portada|portadilla|contraportada|p[aá]gina de (t[ií]tulo|cr[eé]ditos)|cr[eé]ditos|derechos de autor|aviso legal|[ií]ndice|dedicatoria|ep[ií]grafe|cita|agradecimientos|presentaci[oó]n|sinopsis|advertencia|biograf[ií]a|cover|title page|half[- ]title|contents|table of contents|dedication|epigraph|acknowledge?ments|foreword|preface|imprint)\s*([:.–—-].*)?$/i;
const DEBUT = /^(pr[eé]face|postface|prefacio|avant[- ]propos|notes? (de|du|des|sur) (l['’]|la |le )?([eé]diteur|[eé]dition|auteur|autrice|traducteur|traductrice|traduction|pr[eé]sente)|nota (del|de la|sobre la) (editor|editora|autor|autora|traductor|traductora|edici[oó]n|traducci[oó]n)|(du|de la) m[eê]me (auteur|autrice)|del mismo autor|de la misma autora|otras obras|[àa] propos (de|du)|sobre (el autor|la autora|este libro)|about the (author|book)|also by|copyright|remerciements)(?![\p{L}])/iu;
const NUMERO = /^((chapitre|cap[ií]tulo|chapter|livre|libro|partie|parte|part|tome)\s+(1|i|un|une|uno|una|one|premier|premi[eè]re|primero|primera)|(premi[eè]re?|primera?|first) (partie|parte|chapitre|cap[ií]tulo|livre|part)|1|i|prologue|pr[oó]logo)(?![\p{L}\p{N}])/iu;
const COURT = 12; // phrases

export function estLiminaire(titre) {
  const t = String(titre || '').replace(/\s+/g, ' ').trim();
  return SEUL.test(t) || (t.length <= 80 && DEBUT.test(t));
}

// chapitres : [{ titre, phrases (nombre), horsSommaire, declare }] → index du chapitre de départ
export function chapitreDepart(chapitres, titreLivre = '') {
  const total = chapitres.reduce((s, c) => s + c.phrases, 0);
  const livre = titreLivre.trim().toLowerCase();
  const numero = chapitres.findIndex((c) => NUMERO.test(c.titre.trim()));
  const acceptable = (k) => k < chapitres.length && chapitres.slice(0, k).reduce((s, c) => s + c.phrases, 0) <= total * 0.4;
  let d = 0;
  while (d < chapitres.length) {
    const c = chapitres[d];
    const court = c.phrases <= COURT;
    if (estLiminaire(c.titre)) { d++; continue; }
    if (court && numero > d) { d++; continue; } // citation, page de titre…
    // page de titre et mentions légales réunies : hors sommaire, ou portant le titre du livre
    if (c.phrases <= Math.max(COURT, Math.min(80, total * 0.1)) && (c.horsSommaire || c.titre.trim().toLowerCase() === livre)) { d++; continue; }
    break;
  }
  // Début indiqué par l'éditeur : suivi s'il va plus loin sans sauter une grande partie du livre
  const e = chapitres.findIndex((c) => c.declare);
  if (e > d && chapitres.slice(0, e).reduce((s, c) => s + c.phrases, 0) <= total * 0.15) d = e;
  return acceptable(d) ? d : 0;
}
