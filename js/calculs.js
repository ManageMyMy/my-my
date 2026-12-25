// Calculs du budget. Aucune lecture d'écran ni de stockage ici : tout est testable.
// Tous les montants sont en centimes d'euro (nombres entiers).

const deux = (n) => String(n).padStart(2, '0');

/* ---------- Dates ---------- */
export const isoLocal = (d = new Date()) => `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`;
export const versDate = (iso) => { const [a, m, j] = iso.split('-').map(Number); return new Date(a, m - 1, j || 1); };
export const moisDe = (iso) => iso.slice(0, 7);
export const jourPlus = (iso, n) => { const d = versDate(iso); d.setDate(d.getDate() + n); return isoLocal(d); };
export const moisPlus = (mois, n) => { const d = versDate(mois); d.setMonth(d.getMonth() + n); return moisDe(isoLocal(d)); };
export const joursDansMois = (mois) => { const [a, m] = mois.split('-').map(Number); return new Date(a, m, 0).getDate(); };

/* ---------- Montants ---------- */
// « 25 », « 25,5 », « 1 200,50 » -> centièmes ; null si ce n'est pas un montant positif.
export function lireMontant(texte) {
  let s = String(texte ?? '').replace(/[\s\u00a0\u202f€$¥]/g, '');
  if (/^[1-9]\d{0,2}(\.\d{3})+(,\d{1,2})?$/.test(s)) s = s.replace(/\./g, '');
  else if (/^[1-9]\d{0,2}(,\d{3})+(\.\d{1,2})?$/.test(s)) s = s.replace(/,/g, '');
  const m = /^(\d{0,10})(?:[.,](\d{0,2}))?$/.exec(s);
  if (!m || (!m[1] && !m[2])) return null;
  const total = Number(m[1] || 0) * 100 + Number((m[2] || '').padEnd(2, '0'));
  return total > 0 ? total : null;
}

// taux = combien d'unités de la monnaie pour 1 €.
export const versEuros = (centiemes, taux) => Math.round(centiemes / taux);
export const depuisEuros = (centimes, taux) => Math.round(centimes * taux);

/* ---------- Répartition ---------- */
// La répartition valable pour un mois est la dernière commencée avant ou pendant ce mois.
// Modifier le mois en cours crée une nouvelle répartition : les mois passés ne bougent pas.
export function repartitionDu(mois, repartitions) {
  let choisie = null;
  for (const r of repartitions) {
    if (r.depuis <= mois && (!choisie || r.depuis > choisie.depuis)) choisie = r;
  }
  return choisie;
}

export const totalParts = (parts) => Object.values(parts).reduce((t, p) => t + p, 0);

// Partage au centime près : la somme des parts est toujours égale au reste.
export function montantsPrevus(revenu, repartition) {
  const dime = Math.round(revenu * repartition.dime / 100);
  const reste = revenu - dime;
  const lignes = Object.entries(repartition.parts).map(([id, part]) => {
    const exact = reste * part / 100;
    return { id, montant: Math.floor(exact), fraction: exact - Math.floor(exact), part };
  });
  if (totalParts(repartition.parts) === 100) {
    let manque = reste - lignes.reduce((t, l) => t + l.montant, 0);
    for (const l of [...lignes].sort((a, b) => b.fraction - a.fraction)) {
      if (manque <= 0) break;
      if (l.part > 0) { l.montant += 1; manque -= 1; }
    }
  }
  return { dime, parts: Object.fromEntries(lignes.map((l) => [l.id, l.montant])) };
}

/* ---------- Couleurs et textes ---------- */
// Arrondi qui n'annonce jamais un seuil avant qu'il soit atteint (99,8 % -> 99 %).
export function pourcentage(depense, prevu) {
  if (prevu <= 0) return null;
  const brut = Math.max(0, depense) / prevu * 100;
  let p = Math.round(brut);
  for (const seuil of [50, 80, 100]) if (brut < seuil && p >= seuil) p = seuil - 1;
  return p;
}

export function statut({ depense, prevu, sens, dime, revenu, couvert }) {
  if (revenu <= 0) return { couleur: 'neutre', texte: 'Revenu à saisir' };
  if (prevu <= 0) {
    if (depense <= 0) return { couleur: 'neutre', texte: 'Rien de prévu' };
    return sens === 'objectif' ? { couleur: 'vert', texte: 'Au-delà du prévu' } : { couleur: 'rouge', texte: 'Dépassé' };
  }
  const p = depense / prevu * 100;
  if (sens === 'objectif') {
    if (p >= 100) return { couleur: 'vert', texte: dime ? 'Versée' : 'Atteint' };
    return { couleur: 'bleu', texte: p >= 50 ? 'En bonne voie' : 'À compléter' };
  }
  if (p > 100) return { couleur: 'rouge', texte: 'Dépassé' };
  if (p === 100) return { couleur: 'rouge', texte: couvert ? 'Couvert' : 'Limite atteinte' };
  if (p >= 80) return { couleur: 'orange', texte: 'Attention' };
  if (p >= 50) return { couleur: 'jaune', texte: 'Mi-parcours' };
  return { couleur: 'vert', texte: 'Tout va bien' };
}

/* ---------- Bilan d'un mois ---------- */
export function bilanMois(mois, { operations, categories, repartitions, mouvements = [], reports = [] }) {
  const rep = repartitionDu(mois, repartitions);
  const depenses = {};
  let revenu = 0;
  let aClasser = 0;
  let nbAClasser = 0;
  const connues = new Set(categories.map((c) => c.id));
  for (const op of operations) {
    if (op.mois !== mois) continue;
    if (op.sens === 'entree' && op.nature === 'revenu') { revenu += op.montant; continue; }
    if (op.sens === 'entree' && op.nature === 'pret') continue; // noté, sans effet sur le budget
    const signe = op.sens === 'entree' ? -1 : 1; // un remboursement recrédite sa catégorie
    if (op.categorieId && connues.has(op.categorieId)) {
      depenses[op.categorieId] = (depenses[op.categorieId] || 0) + signe * op.montant;
    } else { aClasser += signe * op.montant; nbAClasser += 1; }
  }
  const prevus = montantsPrevus(revenu, rep);
  // Montants déplacés entre catégories, et reste reporté du mois précédent.
  const ajouts = {};
  const ajouter = (id, m) => { ajouts[id] = (ajouts[id] || 0) + m; };
  for (const m of mouvements) if (m.mois === mois) { ajouter(m.de, -m.montant); ajouter(m.vers, m.montant); }
  for (const r of reports) if (moisPlus(r.mois, 1) === mois) for (const [id, m] of Object.entries(r.parts)) ajouter(id, m);
  const actif = revenu > 0 || reports.some((r) => moisPlus(r.mois, 1) === mois && r.montant > 0 && r.vers !== 'aucun');
  const lignes = categories
    .filter((c) => c.role !== 'entrees')
    .filter((c) => c.role === 'dime' || c.id in rep.parts || depenses[c.id] || ajouts[c.id])
    .sort((a, b) => a.ordre - b.ordre)
    .map((c) => {
      const dime = c.role === 'dime';
      const ajout = ajouts[c.id] || 0;
      const prevu = (dime ? prevus.dime : prevus.parts[c.id] || 0) + ajout;
      const depense = depenses[c.id] || 0;
      return {
        id: c.id, categorie: c, dime, prevu, ajout, depense, reste: prevu - depense,
        part: dime ? rep.dime : rep.parts[c.id] || 0,
        cumul: rep.cumul[c.id] ?? !dime,
        pourcent: pourcentage(depense, prevu),
        statut: statut({ depense, prevu, sens: c.sens, dime, revenu: actif ? 1 : 0, couvert: ajout > 0 }),
      };
    });
  const disponible = lignes.filter((l) => l.cumul).reduce((t, l) => t + l.reste, 0) - aClasser;
  return { mois, revenu, actif, lignes, aClasser, nbAClasser, disponible, repartition: rep };
}

// Reste du cumul sans l'investissement ÷ jours restants après aujourd'hui (minimum 1).
export function conseilleParJour(bilan, aujourdhui) {
  if (bilan.mois !== moisDe(aujourdhui) || !bilan.actif) return null;
  const inv = bilan.lignes.find((l) => l.id === 'investissement' && l.cumul);
  const base = bilan.disponible - (inv ? inv.reste : 0);
  const jours = Math.max(1, joursDansMois(bilan.mois) - Number(aujourdhui.slice(8)));
  return Math.max(0, Math.round(base / jours));
}

// Jours écoulés sans dépense. La dîme et l'épargne (hors cumul) ne sont pas des dépenses du quotidien.
// « debut » évite de compter les jours d'avant la première utilisation.
export function joursSansDepense(bilan, operations, aujourdhui, debut) {
  const premier = `${bilan.mois}-01`;
  const dernier = `${bilan.mois}-${deux(joursDansMois(bilan.mois))}`;
  const de = debut > premier ? debut : premier;
  const a = aujourdhui < dernier ? aujourdhui : dernier;
  if (de > a) return 0;
  const horsCumul = new Set(bilan.lignes.filter((l) => !l.cumul).map((l) => l.id));
  const jours = new Set(operations
    .filter((o) => o.sens === 'depense' && !horsCumul.has(o.categorieId) && o.date >= de && o.date <= a)
    .map((o) => o.date));
  return Number(a.slice(8)) - Number(de.slice(8)) + 1 - jours.size;
}

/* ---------- Dépenses fixes et échéances ---------- */
// Une dépense fixe : { id, nom, montant, categorieId, rythme, debut, fin, auto, ignorees }.
export const MOIS_DU_RYTHME = { mois: 1, trimestre: 3, annee: 12 };

// Toutes les dates prévues, dans l'ordre. Le 31 devient le dernier jour des mois plus courts.
export function* datesPrevues({ debut, fin, rythme }) {
  for (let n = 0; ; n += 1) {
    let d = debut;
    if (rythme === 'une') { if (n > 0) return; }
    else if (rythme === 'semaine') d = jourPlus(debut, 7 * n);
    else {
      const m = moisPlus(moisDe(debut), n * MOIS_DU_RYTHME[rythme]);
      d = `${m}-${deux(Math.min(Number(debut.slice(8)), joursDansMois(m)))}`;
    }
    if (fin && d > fin) return;
    yield d;
  }
}

const dejaTraitees = (operations) => new Set(operations.filter((o) => o.fixeId).map((o) => `${o.fixeId}|${o.echeance}`));
const estTraitee = (f, date, traitees) => traitees.has(`${f.id}|${date}`) || (f.ignorees || []).includes(date);

// Échéances ni payées ni ignorées entre deux dates incluses. de = '' : depuis le début, retards compris.
export function echeances(de, a, { fixes = [], operations }) {
  const traitees = dejaTraitees(operations);
  const liste = [];
  for (const fixe of fixes) {
    for (const date of datesPrevues(fixe)) {
      if (date > a) break;
      if (date >= de && !estTraitee(fixe, date, traitees)) liste.push({ fixe, date });
    }
  }
  return liste.sort((x, y) => x.date.localeCompare(y.date) || x.fixe.nom.localeCompare(y.fixe.nom));
}

// null quand tout est payé et qu'il n'y a plus de date.
export function prochaineEcheance(fixe, operations) {
  const traitees = dejaTraitees(operations);
  for (const date of datesPrevues(fixe)) if (!estTraitee(fixe, date, traitees)) return date;
  return null;
}

// Ce qui reste à payer ce mois-ci (retards compris) et ce que devient le budget une fois tout payé.
export function resteAPayer(aujourdhui, donnees) {
  const mois = moisDe(aujourdhui);
  const liste = echeances('', `${mois}-${deux(joursDansMois(mois))}`, donnees);
  const futures = liste.map(({ fixe }) => ({ sens: 'depense', montant: fixe.montant, categorieId: fixe.categorieId, mois, date: aujourdhui }));
  const bilan = bilanMois(mois, { ...donnees, operations: [...donnees.operations, ...futures] });
  return { liste, total: liste.reduce((t, e) => t + e.fixe.montant, 0), disponible: bilan.disponible, conseille: conseilleParJour(bilan, aujourdhui) };
}

// Coût moyen par mois ; une échéance unique n'est pas comptée.
export function coutMensuel(fixes) {
  return Math.round(fixes.reduce((t, f) => t + (f.rythme === 'une' ? 0 : f.rythme === 'semaine' ? f.montant * 52 / 12 : f.montant / MOIS_DU_RYTHME[f.rythme]), 0));
}

/* ---------- Objectifs d'épargne ---------- */
// Tout ce qui est rangé dans la sous-catégorie suivie fait avancer l'objectif.
export function progresObjectif(o, operations, aujourdhui) {
  const notes = operations.filter((x) => x.sens === 'depense' && x.categorieId === o.categorieId && x.sousCategorieId === o.sousCategorieId).reduce((t, x) => t + x.montant, 0);
  const acquis = (o.depart || 0) + notes - o.retraits.reduce((t, r) => t + r.montant, 0);
  const reste = Math.max(0, o.cible - acquis);
  const enRetard = !!o.echeance && o.echeance < aujourdhui && reste > 0;
  let parMois = null;
  if (o.echeance && !enRetard && reste > 0) {
    const [a1, m1] = aujourdhui.split('-').map(Number);
    const [a2, m2] = o.echeance.split('-').map(Number);
    parMois = Math.ceil(reste / Math.max(1, (a2 - a1) * 12 + m2 - m1));
  }
  return { acquis, reste, pourcent: pourcentage(acquis, o.cible), enRetard, parMois };
}

/* ---------- Dettes et prêts ---------- */
const estPret = (o) => o.sens === 'entree' && o.nature === 'pret';
// Les prêts reçus notés dans la saisie sont suivis tout seuls. L'opération liée donne toujours le montant et la date.
export function dettesSuivies({ dettes = [], operations }) {
  const parId = new Map(operations.map((o) => [o.id, o]));
  const suivies = new Set(dettes.map((d) => d.operationId).filter(Boolean));
  const fiches = [...dettes, ...operations.filter((o) => estPret(o) && !suivies.has(o.id)).map((o) => ({ id: `pret-${o.id}`, sens: 'dois', operationId: o.id, echeance: null, versements: [] }))];
  return fiches.map((d) => {
    const op = d.operationId ? parId.get(d.operationId) : null;
    if (d.operationId && !(op && (d.sens === 'dois' ? estPret(op) : op.sens === 'depense'))) return null;
    const paiements = [
      ...d.versements.map((v) => ({ id: v.id, date: v.date, montant: v.montant, operation: false })),
      ...operations.filter((o) => o.detteId === d.id && o.sens === (d.sens === 'dois' ? 'depense' : 'entree')).map((o) => ({ id: o.id, date: o.date, montant: o.montant, operation: true })),
    ].sort((a, b) => b.date.localeCompare(a.date));
    const montant = op ? op.montant : d.montant;
    const rembourse = paiements.reduce((t, p) => t + p.montant, 0);
    const reste = Math.max(0, montant - rembourse);
    return { ...d, nom: d.nom || op?.libelle || 'Prêt reçu', montant, date: op ? op.date : d.date, paiements, rembourse, reste, pourcent: pourcentage(rembourse, montant), soldee: reste === 0 };
  }).filter(Boolean);
}

/* ---------- Voyages ---------- */
export const voyageDu = (date, voyages = []) => voyages.find((v) => v.debut <= date && date <= v.fin) || null;
const ecartJours = (de, a) => Math.round((versDate(a) - versDate(de)) / 864e5);

export function totalVoyage(v, operations, aujourdhui) {
  const liees = operations.filter((o) => o.voyageId === v.id && o.sens === 'depense').sort((a, b) => b.date.localeCompare(a.date));
  const total = liees.reduce((t, o) => t + o.montant, 0);
  const parCategorie = new Map();
  for (const o of liees) parCategorie.set(o.categorieId, (parCategorie.get(o.categorieId) || 0) + o.montant);
  const jours = ecartJours(v.debut, v.fin) + 1;
  const avenir = Math.max(0, ecartJours(aujourdhui, v.debut));
  const fini = aujourdhui > v.fin;
  const reste = v.budget ? v.budget - total : null;
  // Jours qui restent, aujourd'hui compris.
  const restants = fini ? 0 : avenir ? jours : ecartJours(aujourdhui, v.fin) + 1;
  return { operations: liees, total, jours, avenir, fini, jour: ecartJours(v.debut, aujourdhui) + 1, reste, parJour: reste !== null && reste >= 0 && restants ? Math.floor(reste / restants) : null,
    pourcent: v.budget ? pourcentage(total, v.budget) : null, couleur: v.budget ? statut({ depense: total, prevu: v.budget, sens: 'limite', revenu: 1 }).couleur : null,
    categories: [...parCategorie].map(([id, montant]) => ({ id, montant })).sort((a, b) => b.montant - a.montant) };
}

/* ---------- Report du reste ---------- */


// Partage le reste entre les catégories qui en ont encore, en tenant compte des dépassements.
export function partsReport(bilan, vers, montant, valides) {
  if (vers === 'aucun' || montant <= 0) return {};
  if (vers === 'epargne' && valides.includes('epargne')) return { epargne: montant };
  const restes = bilan.lignes.filter((l) => l.cumul && l.reste > 0);
  const secours = restes.find((l) => valides.includes(l.id))?.id || valides[0];
  const total = restes.reduce((t, l) => t + l.reste, 0);
  const parts = {};
  let donne = 0;
  restes.forEach((l, i) => {
    const m = i === restes.length - 1 ? montant - donne : Math.floor(montant * l.reste / total);
    const id = valides.includes(l.id) ? l.id : secours;
    parts[id] = (parts[id] || 0) + m;
    donne += m;
  });
  return parts;
}

// Que faire du reste du mois précédent ? null s'il n'y a rien à demander.
export function reportAFaire(moisActuel, donnees) {
  const bilan = bilanMois(moisPlus(moisActuel, -1), donnees);
  const fait = (donnees.reports || []).find((r) => r.mois === bilan.mois);
  const montant = Math.max(0, bilan.disponible);
  if (fait) return fait.montant !== montant ? { bilan, montant, fait } : null;
  return bilan.actif && montant > 0 ? { bilan, montant, fait: null } : null;
}

/* ---------- Alertes ---------- */
export function listeAlertes(aujourdhui, donnees) {
  const mois = moisDe(aujourdhui);
  const bilan = bilanMois(mois, donnees);
  const jours = joursDansMois(mois) - Number(aujourdhui.slice(8));
  const alertes = [];
  if (bilan.actif) {
    if (bilan.disponible < 0) alertes.push({ type: 'cumul', niveau: 'rouge', montant: -bilan.disponible });
    for (const l of bilan.lignes) {
      if (l.categorie.sens !== 'limite') continue;
      if (l.reste < 0) alertes.push({ type: 'depasse', niveau: 'rouge', ligne: l, couvert: l.cumul && bilan.disponible >= 0 });
      else if (l.statut.couleur === 'rouge' && l.statut.texte !== 'Couvert') alertes.push({ type: 'limite', niveau: 'orange', ligne: l });
      else if (l.statut.couleur === 'orange') alertes.push({ type: 'attention', niveau: 'orange', ligne: l, jours });
    }
  }
  const report = reportAFaire(mois, donnees);
  if (report) alertes.push({ type: 'report', niveau: 'bleu', ...report });
  if (bilan.nbAClasser) alertes.push({ type: 'classer', niveau: 'orange', nombre: bilan.nbAClasser, montant: bilan.aClasser });
  // Seules les échéances à confirmer demandent une action : 3 jours avant, puis tant qu'elles ne sont pas payées.
  for (const e of echeances('', jourPlus(aujourdhui, 3), donnees)) {
    if (!e.fixe.auto) alertes.push({ type: 'echeance', niveau: e.date <= aujourdhui ? 'orange' : 'bleu', echeance: e });
  }
  for (const d of dettesSuivies(donnees)) {
    if (!d.soldee && d.echeance && d.echeance <= jourPlus(aujourdhui, 3)) alertes.push({ type: 'dette', niveau: d.echeance <= aujourdhui ? 'orange' : 'bleu', dette: d });
  }
  if (bilan.actif) {
    for (const l of bilan.lignes) {
      if (l.categorie.sens === 'objectif' && l.reste > 0 && (l.dime || jours <= 7)) alertes.push({ type: 'objectif', niveau: 'bleu', ligne: l, jours });
    }
  }
  // Rappel de sauvegarde : une semaine après la dernière, dès qu'il y a quelque chose à protéger.
  const r = donnees.reglages;
  if (r && r.rappel !== false && donnees.operations.length && aujourdhui >= jourPlus(r.derniereSauvegarde || r.debut, 7)) alertes.push({ type: 'sauvegarde', niveau: 'bleu', derniere: r.derniereSauvegarde || null });
  return { bilan, alertes };
}

/* ---------- Puis-je acheter ceci ? ---------- */
export function simuler(bilan, categorieId, montant) {
  const l = bilan.lignes.find((x) => x.id === categorieId);
  if (!bilan.actif || !l) return null;
  const depense = l.depense + montant;
  const reste = l.prevu - depense;
  const disponible = bilan.disponible - (l.cumul ? montant : 0);
  const pourcent = pourcentage(depense, l.prevu);
  let avis = 'oui';
  if (l.cumul && disponible < 0) avis = 'non';
  else if (l.categorie.sens === 'limite' && reste < 0) avis = l.cumul ? 'couvert' : 'non';
  else if (l.categorie.sens === 'limite' && pourcent >= 80) avis = 'mais';
  return { ligne: l, reste, disponible, pourcent, avis };
}

/* ---------- Agenda ---------- */
// Montant conseillé pour un jour : celui affiché la veille au soir, avant les dépenses du jour.
export function conseilleLe(iso, donnees) {
  const mois = moisDe(iso);
  const avant = { ...donnees, operations: donnees.operations.filter((o) => o.nature === 'revenu' || o.date < iso) };
  const bilan = bilanMois(mois, avant);
  if (!bilan.actif) return null;
  const inv = bilan.lignes.find((l) => l.id === 'investissement' && l.cumul);
  return Math.max(0, Math.round((bilan.disponible - (inv ? inv.reste : 0)) / (joursDansMois(mois) - Number(iso.slice(8)) + 1)));
}

export function agendaMois(mois, donnees) {
  const bilan = bilanMois(mois, donnees);
  const ignores = new Set(bilan.lignes.filter((l) => !l.cumul || l.id === 'investissement').map((l) => l.id));
  const jours = [];
  for (let j = 1; j <= joursDansMois(mois); j += 1) {
    const date = `${mois}-${deux(j)}`;
    const operations = donnees.operations.filter((o) => o.date === date);
    const depense = operations.filter((o) => o.sens === 'depense' && !ignores.has(o.categorieId)).reduce((t, o) => t + o.montant, 0);
    const conseille = depense > 0 ? conseilleLe(date, donnees) : null;
    let couleur = operations.length ? 'neutre' : null;
    if (conseille !== null) couleur = depense <= conseille ? 'vert' : depense <= 2 * conseille ? 'orange' : 'rouge';
    jours.push({ date, operations, depense, conseille, couleur });
  }
  return jours;
}

/* ---------- Bilan par période ---------- */
export function periode(type, date) {
  if (type === 'tout') return { de: '0000-01-01', a: '9999-12-31' };
  if (type === 'jour') return { de: date, a: date };
  if (type === 'semaine') { const de = jourPlus(date, -((versDate(date).getDay() + 6) % 7)); return { de, a: jourPlus(de, 6) }; }
  if (type === 'mois') return { de: `${moisDe(date)}-01`, a: `${moisDe(date)}-${deux(joursDansMois(moisDe(date)))}` };
  return { de: `${date.slice(0, 4)}-01-01`, a: `${date.slice(0, 4)}-12-31` };
}

// Une date située dans la période voisine (n = -1 : précédente, 1 : suivante).
export function periodeVoisine(type, date, n) {
  if (type === 'jour') return jourPlus(date, n);
  if (type === 'semaine') return jourPlus(periode(type, date).de, 7 * n);
  if (type === 'mois') return `${moisPlus(moisDe(date), n)}-01`;
  return `${Number(date.slice(0, 4)) + n}-01-01`;
}

export function operationsPeriode(type, date, operations) {
  const { de, a } = periode(type, date);
  const parMois = type === 'mois' || type === 'annee'; // un salaire « mois suivant » compte alors dans son mois
  return operations.filter((o) => { const cle = parMois ? `${o.mois}-01` : o.date; return cle >= de && cle <= a; });
}

export function bilanPeriode(type, date, { operations, categories }) {
  const { de, a } = periode(type, date);
  const groupes = new Map();
  let revenu = 0;
  for (const o of operationsPeriode(type, date, operations)) {
    if (o.sens === 'entree' && o.nature === 'revenu') { revenu += o.montant; continue; }
    if (o.nature === 'pret') continue;
    const m = o.sens === 'entree' ? -o.montant : o.montant;
    const c = categories.find((x) => x.id === o.categorieId) || null;
    const id = c?.id || '';
    if (!groupes.has(id)) groupes.set(id, { id, categorie: c, montant: 0, sous: new Map() });
    const g = groupes.get(id);
    g.montant += m;
    // Un remboursement n'a pas de sous-catégorie de dépense.
    const s = o.sens === 'entree' ? 'remboursement' : o.sousCategorieId || '';
    g.sous.set(s, (g.sous.get(s) || 0) + m);
  }
  const lignes = [...groupes.values()].sort((x, y) => y.montant - x.montant).map((g) => ({
    ...g,
    sous: [...g.sous].map(([id, montant]) => ({ id, montant, nom: id === 'remboursement' ? 'Remboursements' : g.categorie?.sous.find((s) => s.id === id)?.nom || 'Sans sous-catégorie' }))
      .sort((x, y) => y.montant - x.montant),
  }));
  const somme = (l) => l.reduce((t, x) => t + x.montant, 0);
  return { de, a, revenu, lignes, depenses: somme(lignes.filter((l) => !l.categorie || l.categorie.sens === 'limite')), utilises: somme(lignes) };
}

export function evolution(type, date, categorieId, donnees) {
  const n = { jour: 7, semaine: 6, mois: 6, annee: 4 }[type];
  const points = [];
  let d = date;
  for (let i = 0; i < n; i += 1) {
    const b = bilanPeriode(type, d, donnees);
    points.unshift({ de: b.de, montant: categorieId ? b.lignes.find((l) => l.id === categorieId)?.montant || 0 : b.depenses });
    d = periodeVoisine(type, d, -1);
  }
  return points;
}
