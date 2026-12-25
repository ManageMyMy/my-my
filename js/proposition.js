// Propose une catégorie à partir du libellé, en privilégiant les corrections de l'utilisateur.
import { MOTS, MOTS_ENTREES } from './defauts.js';
import { lireMontant } from './calculs.js';

export const normaliser = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/œ/g, 'oe').replace(/[^a-z0-9]+/g, ' ').trim();

const mots = (t) => normaliser(t).split(' ').filter(Boolean);
const singulier = (m) => (m.length > 3 ? m.replace(/[sx]$/, '') : m);
const chercher = (carte, m) => carte.get(m) ?? carte.get(singulier(m));

// « valide » vérifie que la catégorie existe encore.
export function proposerCategorie(libelle, memoire, valide) {
  const cle = normaliser(libelle);
  if (!cle) return null;
  const garder = (c, s) => (valide(c, null) ? { categorieId: c, sousCategorieId: s && valide(c, s) ? s : null } : null);
  const appris = memoire[cle];
  if (appris) { const r = garder(appris.c, appris.s); if (r) return r; }
  const liste = mots(libelle);
  for (const m of liste) {
    const a = m.length >= 4 && memoire[m];
    if (a) { const r = garder(a.c, a.s); if (r) return r; }
  }
  for (const m of liste) {
    const t = chercher(MOTS, m);
    if (t) { const r = garder(t[0], t[1]); if (r) return r; }
  }
  return null;
}

// Comprend une phrase dictée : « taxi 12 euros 50 » -> 12,50 €, « taxi ». Rien si le montant n'est pas sûr.
const PETITS = ['un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix'];
const NOMBRE = '\\d{1,3}(?:[ .\\u00a0\\u202f]\\d{3})+(?:,\\d{1,2})?|\\d+(?:[.,]\\d{1,2})?';
const MONNAIES = [['EUR', '€|euros?'], ['XOF', 'francs?(?:\\s*c\\.?f\\.?a\\.?)?|f\\s?cfa|cfa'], ['USD', '\\$|dollars?'], ['CNY', '¥|yuans?']];
const MOTIF = new RegExp(`(?<![\\d.,])(${NOMBRE})\\s*(?:${MONNAIES.map(([, m]) => `(${m})`).join('|')})(?![\\p{L}])(?:(?<=€)(\\d{2})(?!\\d)|\\s*(?:et\\s*)?(?:(\\d{1,2})\\s*(?:centimes?|cents?)(?!\\p{L})|(\\d{2})(?![\\d.,%]|\\s*(?:€|\\p{L}))))?`, 'iu');
const AUTOUR = /^(?:[\s,.;:–-]+|(?:j['’]ai (?:payé|dépensé|acheté)|dépensé|payé|acheté|pour|à|de|du|des|en|et)(?!\p{L})|d['’])+|(?:[\s,.;:–-]+|(?<!\p{L})(?:pour|à|de|en|et|coûte))+$/giu;

export function lireDictee(phrase) {
  const t = String(phrase || '').replace(new RegExp(`(?<!\\p{L})(${PETITS.join('|')})(?=\\s+(?:euros?|dollars?|francs?|yuans?)(?!\\p{L}))`, 'giu'), (m) => PETITS.indexOf(m.toLowerCase()) + 1);
  const m = MOTIF.exec(t);
  if (!m) return null;
  const reste = `${t.slice(0, m.index)} ${t.slice(m.index + m[0].length)}`;
  if (MOTIF.test(reste)) return null; // deux montants : à la personne de choisir
  const cents = m[6] || m[7] || m[8];
  if (cents && /,\d{1,2}$/.test(m[1])) return null;
  const montant = lireMontant(m[1].replace(/\s/g, ''));
  if (!montant) return null;
  const libelle = reste.replace(/\s+/g, ' ').replace(AUTOUR, '').trim();
  return { montant: montant + Number(cents || 0), devise: MONNAIES.find((_, i) => m[i + 2])[0], libelle: libelle && libelle[0].toUpperCase() + libelle.slice(1) };
}

export const ressembleAUneEntree = (libelle) => mots(libelle).some((m) => ['salaire', 'recu', 'recue', 'recus'].includes(singulier(m)) || m === 'recu');

export function proposerEntree(libelle) {
  for (const m of mots(libelle)) { const t = chercher(MOTS_ENTREES, m); if (t) return t; }
  return null;
}
