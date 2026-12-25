// Données en mémoire et actions qui les modifient.
import { toutLire, ecrire as ecrireFiches, nouvellePhoto, demanderPersistance } from './stockage.js';
import { CATEGORIES, CATEGORIE_DETTES, REPARTITION, DEVISES } from './defauts.js';
import { isoLocal, moisDe, repartitionDu, totalParts, partsReport, echeances } from './calculs.js';
import { normaliser } from './proposition.js';

export const etat = { reglages: null, categories: [], operations: [], repartitions: [], mouvements: [], reports: [], fixes: [], objectifs: [], dettes: [], voyages: [], memoire: null };

export const uuid = () => crypto.randomUUID();
export const aujourdhui = () => isoLocal();
const copie = (o) => JSON.parse(JSON.stringify(o));

// Ajoute identifiant, auteur et dates (utile pour un futur partage).
function dater(fiche) {
  const maintenant = new Date().toISOString();
  return { ...fiche, id: fiche.id || uuid(), auteur: fiche.auteur || etat.reglages.profilId, creeLe: fiche.creeLe || maintenant, modifieLe: maintenant };
}

const RANGEMENT = { categorie: 'categories', operation: 'operations', repartition: 'repartitions', mouvement: 'mouvements', report: 'reports', fixe: 'fixes', objectif: 'objectifs', dette: 'dettes', voyage: 'voyages' };

// La photo d'une opération supprimée, ou remplacée, part avec elle.
function ecrire(fiches, ids = [], photos = []) {
  const suivantes = new Map(fiches.filter((f) => f.type === 'operation').map((f) => [f.id, f.photo?.id]));
  const perdues = etat.operations.filter((o) => o.photo && (ids.includes(o.id) || (suivantes.has(o.id) && suivantes.get(o.id) !== o.photo.id))).map((o) => o.photo.id);
  return ecrireFiches(fiches, [...ids, ...perdues], photos);
}

// La mémoire n'est modifiée qu'après une écriture réussie.
const sauver = (...fiches) => sauverAvec([], ...fiches);
async function sauverAvec(photos, ...fiches) {
  const datees = fiches.map(dater);
  await ecrire(datees, [], photos);
  for (const f of datees) {
    if (f.type === 'reglages') etat.reglages = f;
    else if (f.type === 'memoire') etat.memoire = f;
    else {
      const liste = etat[RANGEMENT[f.type]];
      const i = liste.findIndex((x) => x.id === f.id);
      if (i < 0) liste.push(f); else liste[i] = f;
    }
  }
  return datees;
}

// Renvoie le nombre de dépenses fixes enregistrées toutes seules.
export async function charger() {
  const fiches = await toutLire();
  etat.reglages = fiches.find((f) => f.type === 'reglages') || null;
  if (!etat.reglages) {
    const profilId = uuid();
    etat.reglages = { type: 'reglages', id: 'reglages', profilId, prenom: null, apparence: 'auto', devise: 'EUR', taux: {}, debut: aujourdhui() };
    await sauver(etat.reglages, { type: 'memoire', id: 'memoire', mots: {} }, { type: 'repartition', ...copie(REPARTITION) },
      ...CATEGORIES.map((c) => ({ type: 'categorie', ...copie(c) })));
    return 0;
  }
  etat.memoire = fiches.find((f) => f.type === 'memoire') || { type: 'memoire', id: 'memoire', mots: {} };
  for (const [type, cle] of Object.entries(RANGEMENT)) etat[cle] = fiches.filter((f) => f.type === type);
  // Un souci ici ne doit pas empêcher d'ouvrir l'application.
  return enregistrerDues().catch((e) => { console.error(e); return 0; });
}

/* ---------- Lecture ---------- */
export const categorie = (id) => etat.categories.find((c) => c.id === id) || null;
export const categoriesActives = () => etat.categories.filter((c) => !c.supprime && c.role !== 'entrees').sort((a, b) => a.ordre - b.ordre);
export const sousActives = (c) => (c?.sous || []).filter((s) => !s.supprime);
export const existe = (c, s) => {
  const cat = categorie(c);
  return !!cat && !cat.supprime && (!s || sousActives(cat).some((x) => x.id === s));
};
export const repartitionActuelle = () => repartitionDu(moisDe(aujourdhui()), etat.repartitions);
export const tauxDe = (devise) => (devise === 'EUR' ? 1 : DEVISES[devise].fixe || etat.reglages.taux[devise]?.valeur || null);

/* ---------- Réglages ---------- */
export const changerReglages = (modifs) => sauver({ ...etat.reglages, ...modifs });
export const changerTaux = (devise, valeur) => changerReglages({ taux: { ...etat.reglages.taux, [devise]: { valeur, date: aujourdhui() } } });

/* ---------- Opérations ---------- */
// photo : des octets pour la joindre, null pour la retirer, rien pour ne pas y toucher.
export async function enregistrerOperation(op, retenir, photo) {
  const jointe = photo ? nouvellePhoto(photo) : null;
  const fiches = [{ type: 'operation', ...op, ...(photo === undefined ? {} : { photo: jointe && { id: jointe.id, taille: photo.length } }) }];
  const cle = normaliser(op.libelle);
  if (retenir && cle && op.sens === 'depense' && op.categorieId) {
    const cible = { c: op.categorieId, s: op.sousCategorieId || null };
    fiches.push({ ...etat.memoire, mots: { ...etat.memoire.mots, [cle]: cible } });
  }
  const [faite] = await sauverAvec(jointe ? [jointe] : [], ...fiches);
  demanderPersistance();
  return faite;
}

export const operationsAvecPhoto = (avant = '9999') => etat.operations.filter((o) => o.photo && o.date < avant);
export const supprimerPhotos = (avant) => sauver(...operationsAvecPhoto(avant).map((o) => ({ ...o, photo: null })));

export async function supprimerOperation(id) {
  const op = etat.operations.find((o) => o.id === id);
  const f = op?.fixeId && etat.fixes.find((x) => x.id === op.fixeId);
  // Une dépense fixe automatique supprimée ne doit pas revenir au prochain démarrage.
  const notee = f?.auto ? dater({ ...f, ignorees: [...f.ignorees, op.echeance] }) : null;
  const liees = etat.dettes.filter((d) => d.operationId === id).map((d) => d.id);
  await ecrire(notee ? [notee] : [], [id, ...liees]);
  etat.dettes = etat.dettes.filter((d) => !liees.includes(d.id));
  if (notee) etat.fixes = etat.fixes.map((x) => (x.id === notee.id ? notee : x));
  etat.operations = etat.operations.filter((o) => o.id !== id);
}

/* ---------- Dépenses fixes ---------- */
// L'identifiant dépend de l'échéance : deux onglets ouverts ne peuvent pas l'enregistrer deux fois.
const operationFixe = (f, echeance, { montant = f.montant, date = echeance } = {}) => {
  const c = existe(f.categorieId) ? f.categorieId : null;
  return { type: 'operation', id: `fixe-${f.id}-${echeance}`, sens: 'depense', nature: null, montant, devise: 'EUR', montantDevise: montant, taux: 1,
    libelle: f.nom, date, mois: moisDe(date), categorieId: c, sousCategorieId: c && f.sousCategorieId && existe(c, f.sousCategorieId) ? f.sousCategorieId : null, fixeId: f.id, echeance };
};

// Enregistre les dépenses automatiques arrivées à leur date, y compris si l'application est restée fermée.
export async function enregistrerDues() {
  const dues = echeances('', aujourdhui(), etat).filter((e) => e.fixe.auto);
  if (dues.length) await sauver(...dues.map((e) => operationFixe(e.fixe, e.date)));
  return dues.length;
}

export const payerEcheance = ({ fixe, date }, reel) => sauver(operationFixe(fixe, date, reel));
export const ignorerEcheance = ({ fixe, date }) => sauver({ ...fixe, ignorees: [...fixe.ignorees, date] });

export async function enregistrerFixe(f) {
  await sauver({ type: 'fixe', ignorees: [], ...f });
  return enregistrerDues();
}

// Les dépenses déjà enregistrées restent dans l'historique.
export async function supprimerFixe(id) {
  await ecrire([], [id]);
  etat.fixes = etat.fixes.filter((f) => f.id !== id);
}

/* ---------- Objectifs d'épargne ---------- */
const operationSimple = (o) => ({ type: 'operation', id: uuid(), sens: 'depense', nature: null, categorieId: null, sousCategorieId: null, devise: 'EUR', taux: 1, ...o, montantDevise: o.montant, mois: moisDe(o.date) });

export const categorieEpargne = () => (existe('epargne') ? categorie('epargne') : categoriesActives().find((c) => c.sens === 'objectif' && c.role !== 'dime')) || null;

// nouvelleDans : catégorie où créer une sous-catégorie du même nom, en une seule écriture.
export function enregistrerObjectif(o, nouvelleDans) {
  const fiche = { type: 'objectif', depart: 0, retraits: [], ...o };
  if (!nouvelleDans) return sauver(fiche);
  const s = { id: uuid(), nom: o.nom, creeLe: new Date().toISOString() };
  return sauver({ ...fiche, categorieId: nouvelleDans.id, sousCategorieId: s.id }, { ...nouvelleDans, sous: [...nouvelleDans.sous, s] });
}
export const mettreDeCote = (o, { montant, date }) => sauver(operationSimple({ montant, date, libelle: o.nom, categorieId: o.categorieId, sousCategorieId: o.sousCategorieId }));
export const retirerObjectif = (o, { montant, date }) => sauver({ ...o, retraits: [...o.retraits, { id: uuid(), montant, date }] });
export async function supprimerObjectif(id) {
  await ecrire([], [id]);
  etat.objectifs = etat.objectifs.filter((o) => o.id !== id);
}

/* ---------- Dettes et prêts ---------- */
// La fiche enregistrée ; un prêt reçu dans la saisie n'en a pas avant sa première modification.
const ficheDette = (d) => etat.dettes.find((x) => x.id === d.id) || { type: 'dette', id: d.id, sens: d.sens, operationId: d.operationId || null, echeance: d.echeance || null, versements: [] };

export function enregistrerDette(ancienne, { sens, nom, montant, date, echeance }, categorieId) {
  const fiche = { ...(ancienne ? ficheDette(ancienne) : { type: 'dette', id: uuid(), sens, operationId: null, versements: [], ...(sens === 'prete' ? { categorieId } : {}) }), nom, montant, date, echeance };
  if (!ancienne && sens === 'prete' && categorieId) {
    const op = operationSimple({ montant, date, libelle: `Prêt à ${nom}`, categorieId });
    return sauver({ ...fiche, operationId: op.id }, op);
  }
  const op = fiche.operationId && etat.operations.find((o) => o.id === fiche.operationId);
  if (!op || (op.montant === montant && op.date === date)) return sauver(fiche);
  return sauver(fiche, { ...op, date, mois: op.date === date ? op.mois : moisDe(date), ...(op.montant === montant ? {} : { montant, montantDevise: montant, devise: 'EUR', taux: 1 }) });
}

// Avec une catégorie, le remboursement est une opération du budget ; sinon il est gardé dans la fiche.
export function enregistrerVersement(d, { montant, date, categorieId }) {
  const fiche = { ...ficheDette(d), categorieId };
  if (!categorieId) return sauver({ ...fiche, versements: [...fiche.versements, { id: uuid(), montant, date }] });
  const recu = d.sens === 'prete' ? { sens: 'entree', nature: 'remboursement', sousCategorieId: 'ent-remboursement' } : {};
  return sauver(fiche, operationSimple({ montant, date, libelle: `Remboursement · ${d.nom}`, categorieId, detteId: d.id, ...recu }));
}
export const retirerVersement = (d, id) => { const f = ficheDette(d); return sauver({ ...f, versements: f.versements.filter((v) => v.id !== id) }); };

export async function supprimerDette(d) {
  const ids = [d.id, d.operationId, ...d.paiements.filter((p) => p.operation).map((p) => p.id)].filter(Boolean);
  await ecrire([], ids);
  etat.dettes = etat.dettes.filter((x) => x.id !== d.id);
  etat.operations = etat.operations.filter((o) => !ids.includes(o.id));
}

/* ---------- Voyages ---------- */
export const enregistrerVoyage = (v) => sauver({ type: 'voyage', ...v });
export async function supprimerVoyage(id) {
  await ecrire([], [id]);
  etat.voyages = etat.voyages.filter((v) => v.id !== id);
}

/* ---------- Répartition ---------- */
function nouvelleRepartition(modifs) {
  const mois = moisDe(aujourdhui());
  const actuelle = repartitionActuelle();
  const r = { ...copie(actuelle), ...modifs };
  if (totalParts(r.parts) !== 100) throw new Error('Le total doit faire 100 %.');
  if (actuelle.depuis === mois) return r;
  const { id, creeLe, modifieLe, auteur, ...contenu } = r;
  return { ...contenu, depuis: mois };
}

export const changerRepartition = (modifs) => sauver(nouvelleRepartition(modifs));

export async function appliquerModele(modele) {
  const parts = {};
  const fiches = [];
  const r = repartitionActuelle();
  const cumul = { ...r.cumul };
  for (const c of categoriesActives()) if (c.role !== 'dime') parts[c.id] = 0;
  for (const [id, p] of Object.entries(modele.parts)) {
    if (p === 0 && !(id in parts)) continue;
    parts[id] = p;
    const c = categorie(id);
    if (!c) { fiches.push({ type: 'categorie', ...copie(CATEGORIE_DETTES) }); cumul[id] = false; }
    else if (c.supprime) fiches.push({ ...c, supprime: false });
  }
  await sauver(nouvelleRepartition({ parts, cumul }), ...fiches);
}

/* ---------- Déplacer, couvrir, reporter ---------- */
export const enregistrerMouvement = (m) => sauver({ type: 'mouvement', date: aujourdhui(), ...m });

export async function annulerMouvement(id) {
  await ecrire([], [id]);
  etat.mouvements = etat.mouvements.filter((m) => m.id !== id);
}

// vers : « suivant », « epargne » ou « aucun ». Refaire un report remplace le précédent.
export function enregistrerReport(bilan, vers) {
  const ancien = etat.reports.find((r) => r.mois === bilan.mois);
  const montant = Math.max(0, bilan.disponible);
  const valides = categoriesActives().filter((c) => c.role !== 'dime').map((c) => c.id);
  return sauver({ ...(ancien || {}), type: 'report', mois: bilan.mois, vers, montant, parts: partsReport(bilan, vers, montant, valides) });
}

/* ---------- Catégories ---------- */
export async function creerCategorie({ nom, couleur, sens, part, sourceId }) {
  const id = uuid();
  const r = repartitionActuelle();
  const parts = { ...r.parts, [id]: part };
  if (part > 0) parts[sourceId] -= part;
  if (part > 0 && !(parts[sourceId] >= 0)) throw new Error('Pas assez de points dans cette catégorie.');
  const ordre = Math.max(...etat.categories.filter((c) => c.role !== 'entrees').map((c) => c.ordre)) + 1;
  await sauver({ type: 'categorie', id, nom, couleur, sens, ordre, sous: [] },
    nouvelleRepartition({ parts, cumul: { ...r.cumul, [id]: sens === 'limite' } }));
  return id;
}

export const modifierCategorie = (c, modifs) => sauver({ ...c, ...modifs });

// L'historique est gardé : la catégorie est seulement masquée.
export async function supprimerCategorie(c, destinationId) {
  const parts = { ...repartitionActuelle().parts };
  const points = parts[c.id] || 0;
  delete parts[c.id];
  if (points) parts[destinationId] += points;
  await sauver({ ...c, supprime: true }, nouvelleRepartition({ parts }));
}

export const changerCumul = (id, valeur) => changerRepartition({ cumul: { ...repartitionActuelle().cumul, [id]: valeur } });

export async function ajouterSous(c, nom) {
  const s = { id: uuid(), nom, creeLe: new Date().toISOString() };
  await modifierCategorie(c, { sous: [...c.sous, s] });
  return s.id;
}
export const modifierSous = (c, sousId, modifs) => modifierCategorie(c, { sous: c.sous.map((s) => (s.id === sousId ? { ...s, ...modifs } : s)) });
