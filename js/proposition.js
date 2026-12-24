// Propose une catégorie à partir du libellé, en privilégiant les corrections de l'utilisateur.
import { MOTS, MOTS_ENTREES } from './defauts.js';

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

export const ressembleAUneEntree = (libelle) => mots(libelle).some((m) => ['salaire', 'recu', 'recue', 'recus'].includes(singulier(m)) || m === 'recu');

export function proposerEntree(libelle) {
  for (const m of mots(libelle)) { const t = chercher(MOTS_ENTREES, m); if (t) return t; }
  return null;
}
