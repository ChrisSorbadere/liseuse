// Détecte si un texte est en français ou en espagnol (mots outils et lettres propres à chaque langue).
const FR = ['le', 'la', 'les', 'des', 'du', 'et', 'est', 'une', 'un', 'il', 'elle', 'dans', 'qui', 'que', 'pour', 'pas', 'sur', 'avec', 'ce', 'cette', 'au', 'aux', 'nous', 'vous', 'mais', 'ou', 'son', 'ses', 'sont', 'ont', 'était', 'être', 'plus', 'tout'];
const ES = ['el', 'los', 'las', 'del', 'y', 'es', 'una', 'un', 'en', 'que', 'por', 'para', 'con', 'no', 'se', 'su', 'sus', 'al', 'lo', 'como', 'pero', 'muy', 'está', 'son', 'era', 'ser', 'hay', 'más', 'todo', 'este', 'esta', 'yo', 'ella'];
const SFR = new Set(FR), SES = new Set(ES);

export function detecterLangue(texte) {
  const t = String(texte || '').toLowerCase().slice(0, 20000);
  const mots = t.match(/[\p{L}']+/gu) || [];
  let fr = 0, es = 0;
  for (const m of mots) {
    const w = m.replace(/^[ldjmnstc]'|^qu'/, '');
    if (m !== w) fr += 1; // élision : l', d', qu'…
    if (SFR.has(w)) fr++;
    if (SES.has(w)) es++;
  }
  fr += (t.match(/[çèêëàâîïôûùœ]/g) || []).length * 0.5;
  es += (t.match(/[ñ¿¡]/g) || []).length * 2 + (t.match(/[óú]/g) || []).length * 0.3;
  return es > fr ? 'es' : 'fr';
}
