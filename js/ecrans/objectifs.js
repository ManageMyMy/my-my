// Objectifs d'épargne, dettes (ce que je dois) et prêts (ce qu'on me doit).
import { etat, aujourdhui, categorie, categoriesActives, sousActives, existe, categorieEpargne, enregistrerObjectif, mettreDeCote, retirerObjectif, supprimerObjectif,
  enregistrerDette, enregistrerVersement, retirerVersement, supprimerDette } from '../etat.js';
import { dettesSuivies, progresObjectif } from '../calculs.js';
import { h, argent, champ, champMontant, fenetre, confirmer, dateLongue, dire, essayer, lireMontant, point } from '../ui.js';

const HORS = 'hors';
const NOUVELLE = 'nouvelle';
const champNom = (valeur, exemple) => h('input', { maxlength: 40, autocomplete: 'off', placeholder: exemple, value: valeur || '' });
const champDate = (valeur, max) => h('input', { type: 'date', value: valeur || '', max });
const barre = (pourcent, couleur) => h('div', { classe: `barre ${couleur}`, 'aria-hidden': 'true' }, h('span', { style: { width: `${Math.min(100, Math.max(0, pourcent || 0))}%` } }));
const bouton = (texte, onclick, { classe = 'leger', nom } = {}) => h('button', { type: 'button', classe: `bouton ${classe}`, 'aria-label': nom, onclick }, texte);
const suite = (texte, rendre) => (ok) => { if (ok) { dire(texte); rendre(); } };
const MONTANT = 'Saisis un montant, par exemple 25 ou 25,50.';
const mauvaiseDate = (d) => (!d || d > aujourdhui() ? 'Choisis une date, au plus tard aujourd’hui.' : null);

/* ---------- Objectifs ---------- */
function fenetreObjectif(o, rendre) {
  const epargne = categorieEpargne();
  const nom = champNom(o?.nom, 'Exemple : fonds d’urgence');
  const cible = champMontant(o?.cible);
  const date = champDate(o?.echeance);
  const depart = champMontant(o?.depart);
  const prises = new Set(etat.objectifs.filter((x) => x.id !== o?.id).map((x) => x.sousCategorieId));
  const possibles = categoriesActives().filter((c) => c.sens === 'objectif' && c.role !== 'dime').flatMap((c) => sousActives(c).filter((s) => !prises.has(s.id)).map((s) => ({ c, s })));
  const cle = (c, s) => `${c}|${s}`;
  let choisie = !!o;
  const lien = h('select', { onchange: () => { choisie = true; expliquer(); } }, !o && epargne && h('option', { value: NOUVELLE }, `Nouvelle sous-catégorie · ${epargne.nom}`),
    possibles.map(({ c, s }) => h('option', { value: cle(c.id, s.id) }, `${c.nom} · ${s.nom}`)));
  const aide = h('p', { classe: 'petit', 'aria-live': 'polite' });
  if (o) {
    const actuelle = cle(o.categorieId, o.sousCategorieId);
    if (![...lien.options].some((x) => x.value === actuelle)) lien.append(h('option', { value: actuelle }, categorie(o.categorieId)?.sous.find((s) => s.id === o.sousCategorieId)?.nom || 'Actuelle'));
    lien.value = actuelle;
  }
  const lire = () => { const [categorieId, sousCategorieId] = lien.value.split('|'); return { categorieId, sousCategorieId }; };
  function expliquer() {
    if (lien.value === NOUVELLE) { aide.textContent = 'Elle portera le nom de l’objectif. Tout ce que tu y ranges fait avancer l’objectif.'; return; }
    const deja = progresObjectif({ cible: 1, depart: 0, retraits: [], ...lire() }, etat.operations, aujourdhui()).acquis;
    aide.textContent = deja > 0 ? `Les ${argent(deja)} déjà notés dans cette sous-catégorie sont comptés automatiquement.` : 'Tout ce que tu ranges dans cette sous-catégorie fait avancer l’objectif.';
  }
  // « Fonds d'urgence » existe déjà : on propose la sous-catégorie du même nom.
  nom.addEventListener('input', () => {
    if (choisie) return;
    const simple = (t) => t.toLowerCase().replace(/’/g, "'").trim();
    const meme = possibles.find(({ s }) => simple(s.nom) === simple(nom.value));
    lien.value = meme ? cle(meme.c.id, meme.s.id) : epargne ? NOUVELLE : lien.value;
    expliquer();
  });
  expliquer();
  return fenetre({
    titre: o ? 'Modifier l’objectif' : 'Nouvel objectif',
    contenu: [champ('Nom', nom), champ('Montant à atteindre (€)', cible), champ('Pour quelle date ? (facultatif)', date), champ('Sous-catégorie suivie', lien), aide,
      champ('Déjà mis de côté avant l’application (facultatif)', depart)],
    valider: async () => {
      const n = nom.value.trim();
      const c = lireMontant(cible.value);
      const d = depart.value.trim() ? lireMontant(depart.value) ?? (/^[0.,\s]+$/.test(depart.value) ? 0 : null) : 0;
      if (!n) return 'Donne un nom à l’objectif.';
      if (!c) return MONTANT;
      if (d === null) return 'Le montant déjà mis de côté n’est pas lisible.';
      if (date.value && date.value !== o?.echeance && date.value <= aujourdhui()) return 'Choisis une date à venir.';
      if (!lien.value) return 'Crée d’abord une catégorie de type « Objectif à atteindre ».';
      const nouvelle = lien.value === NOUVELLE;
      if (nouvelle && sousActives(epargne).some((s) => s.nom.toLowerCase() === n.toLowerCase())) return 'Cette sous-catégorie existe déjà : choisis-la dans la liste, ou change le nom.';
      await enregistrerObjectif({ ...(o || {}), nom: n, cible: c, echeance: date.value || null, depart: d, ...(nouvelle ? {} : lire()) }, nouvelle ? epargne : null);
      return null;
    },
    extra: o && { texte: 'Supprimer cet objectif', action: async () => {
      if (await confirmer(`Supprimer « ${o.nom} » ?`, 'Le suivi disparaît. L’argent déjà noté reste dans ton historique et dans ton épargne.', 'Supprimer', true)
        && await essayer(async () => { await supprimerObjectif(o.id); return true; })) { dire('Objectif supprimé'); rendre(); }
    } },
  }).then(suite('Objectif enregistré', rendre));
}

function fenetreArgent(o, p, retrait, rendre) {
  const montant = champMontant(!retrait && p.parMois ? Math.min(p.parMois, p.reste) : null);
  const date = champDate(aujourdhui(), aujourdhui());
  return fenetre({
    titre: retrait ? `Retirer de « ${o.nom} »` : `Mettre de côté · ${o.nom}`, bouton: retrait ? 'Retirer' : 'Enregistrer',
    contenu: [champ('Montant (€)', montant), champ('Date', date),
      h('p', { classe: 'petit' }, retrait ? 'L’objectif recule, mais ton budget du mois ne change pas : cet argent venait de ton épargne.' : `Noté comme une opération dans « ${categorie(o.categorieId)?.nom || 'À classer'} ».`)],
    valider: async () => {
      const v = lireMontant(montant.value);
      if (!v) return MONTANT;
      const souci = mauvaiseDate(date.value);
      if (souci) return souci;
      if (retrait && v > p.acquis) return `Il n’y a que ${argent(Math.max(0, p.acquis))} dans cet objectif.`;
      await (retrait ? retirerObjectif : mettreDeCote)(o, { montant: v, date: date.value });
      return null;
    },
  }).then(suite(retrait ? 'Retrait noté' : 'Mis de côté', rendre));
}

function resumeObjectif(p, o) {
  if (p.reste === 0) return 'Objectif atteint. Bravo !';
  if (!o.echeance) return `Encore ${argent(p.reste)}.`;
  if (p.enRetard) return `Encore ${argent(p.reste)}. La date du ${dateLongue(o.echeance)} est passée.`;
  return `Encore ${argent(p.reste)} d’ici le ${dateLongue(o.echeance)}, soit environ ${argent(p.parMois)} par mois.`;
}

function carteObjectif(o, rendre) {
  const p = progresObjectif(o, etat.operations, aujourdhui());
  const atteint = p.reste === 0;
  return h('section', { classe: 'carte' },
    h('div', { classe: 'rang' }, h('h3', {}, point(categorie(o.categorieId)?.couleur || '#8a90a6'), o.nom), h('span', { classe: `pastille ${atteint ? 'vert' : 'bleu'}` }, atteint ? 'Atteint' : `${p.pourcent} %`)),
    barre(p.pourcent, atteint ? 'vert' : 'bleu'),
    h('p', {}, h('strong', {}, argent(p.acquis)), ` sur ${argent(o.cible)}`),
    h('p', { classe: 'petit' }, resumeObjectif(p, o)),
    h('div', { classe: 'actions souples' },
      bouton('Épargner', () => fenetreArgent(o, p, false, rendre), { classe: '', nom: `Mettre de côté pour ${o.nom}` }),
      p.acquis > 0 && bouton('Retirer', () => fenetreArgent(o, p, true, rendre), { nom: `Retirer de ${o.nom}` }),
      bouton('Modifier', () => fenetreObjectif(o, rendre), { nom: `Modifier ${o.nom}` })));
}

/* ---------- Dettes et prêts ---------- */
// Liste des catégories, avec la possibilité de ne pas toucher au budget.
function choixCategorie(valeur) {
  const s = h('select', {}, h('option', { value: HORS }, 'Ne pas compter dans le budget'), categoriesActives().filter((c) => c.role !== 'dime').map((c) => h('option', { value: c.id }, c.nom)));
  s.value = existe(valeur) ? valeur : HORS;
  return { el: s, lire: () => (s.value === HORS ? null : s.value) };
}

function fenetreDette(d, sens, rendre) {
  const dois = sens === 'dois';
  const nom = champNom(d?.nom, dois ? 'Exemple : Paul, ou la banque' : 'Exemple : Paul');
  const montant = champMontant(d?.montant);
  const date = champDate(d?.date || aujourdhui(), aujourdhui());
  const echeance = champDate(d?.echeance);
  const cat = choixCategorie(null);
  return fenetre({
    titre: d ? 'Modifier' : dois ? 'Ce que je dois' : 'Ce qu’on me doit',
    contenu: [champ(dois ? 'À qui ?' : 'Qui ?', nom), champ('Montant total (€)', montant), champ('Depuis le', date), champ('À rendre avant le (facultatif)', echeance),
      !d && !dois && champ('Retirer cet argent de', cat.el, 'Choisis une catégorie si tu viens de prêter cet argent : ton disponible baissera, puis remontera à chaque remboursement.'),
      !d && dois && h('p', { classe: 'petit' }, 'Noter une dette ne change pas ton budget. Seuls les remboursements comptent.')],
    valider: async () => {
      const n = nom.value.trim();
      const v = lireMontant(montant.value);
      if (!n) return 'Écris un nom.';
      if (!v) return MONTANT;
      const souci = mauvaiseDate(date.value);
      if (souci) return souci;
      if (echeance.value && echeance.value < date.value) return 'La date de remboursement doit être après la date de départ.';
      if (d && v < d.rembourse) return `${argent(d.rembourse)} sont déjà remboursés : le total ne peut pas être plus petit.`;
      await enregistrerDette(d, { sens, nom: n, montant: v, date: date.value, echeance: echeance.value || null }, d ? null : cat.lire());
      return null;
    },
    extra: d && { texte: 'Supprimer', action: () => effacerDette(d, rendre) },
  }).then(suite(dois ? 'Dette enregistrée' : 'Prêt enregistré', rendre));
}

async function effacerDette(d, rendre) {
  const nb = d.paiements.filter((p) => p.operation).length + (d.operationId ? 1 : 0);
  if (!await confirmer(`Supprimer « ${d.nom} » ?`, `${nb ? `${nb} opération${nb > 1 ? 's liées seront supprimées' : ' liée sera supprimée'} aussi, et ton budget sera recalculé. ` : ''}À utiliser en cas d’erreur : une fois soldé, tu peux le garder dans l’historique.`, 'Supprimer', true)) return;
  if (await essayer(async () => { await supprimerDette(d); return true; })) { dire('Supprimé'); rendre(); }
}

function fenetreVersement(d, rendre) {
  const dois = d.sens === 'dois';
  const montant = champMontant(d.reste);
  const date = champDate(aujourdhui(), aujourdhui());
  const cat = choixCategorie(d.categorieId === undefined && dois ? (existe('dettes') ? 'dettes' : 'essentiel') : d.categorieId);
  return fenetre({
    titre: dois ? `Rembourser ${d.nom}` : `${d.nom} m’a rendu`,
    contenu: [champ('Montant (€)', montant), champ('Date', date), champ(dois ? 'Compter comme dépense dans' : 'Remettre cet argent dans', cat.el)],
    valider: async () => {
      const v = lireMontant(montant.value);
      if (!v) return MONTANT;
      if (v > d.reste) return `Il ne reste que ${argent(d.reste)}. Si le total a changé, corrige-le avec « Modifier ».`;
      const souci = mauvaiseDate(date.value);
      if (souci) return souci;
      await enregistrerVersement(d, { montant: v, date: date.value, categorieId: cat.lire() });
      return null;
    },
  }).then(suite('Remboursement enregistré', rendre));
}

function carteDette(d, rendre) {
  const dois = d.sens === 'dois';
  const retard = !d.soldee && d.echeance && d.echeance < aujourdhui();
  const enlever = async (p) => {
    if (await confirmer('Retirer ce remboursement ?', `${argent(p.montant)}, le ${dateLongue(p.date)}.`, 'Retirer', true) && await essayer(async () => { await retirerVersement(d, p.id); return true; })) { dire('Remboursement retiré'); rendre(); }
  };
  return h('section', { classe: 'carte' },
    h('div', { classe: 'rang' }, h('h3', {}, d.nom), h('span', { classe: `pastille ${d.soldee ? 'vert' : retard ? 'rouge' : 'bleu'}` }, d.soldee ? 'Soldé' : retard ? 'En retard' : `${d.pourcent} %`)),
    barre(d.pourcent, d.soldee ? 'vert' : 'bleu'),
    h('p', {}, h('strong', {}, d.soldee ? 'Tout est remboursé' : `Reste ${argent(d.reste)}`), ` · ${argent(d.rembourse)} sur ${argent(d.montant)}`),
    h('p', { classe: 'petit' }, `Depuis le ${dateLongue(d.date)}${d.echeance ? ` · à rendre avant le ${dateLongue(d.echeance)}` : ''}`),
    d.paiements.length > 0 && h('details', {}, h('summary', {}, h('span', {}, `${d.paiements.length} remboursement${d.paiements.length > 1 ? 's' : ''}`)),
      h('ul', {}, d.paiements.map((p) => h('li', { classe: 'rang petit' }, h('span', {}, dateLongue(p.date), !p.operation && ' · hors budget'), h('strong', {}, argent(p.montant)),
        p.operation ? h('a', { classe: 'bouton mini', href: `#/saisie/${p.id}`, 'aria-label': `Modifier le remboursement du ${dateLongue(p.date)}` }, 'Voir')
          : bouton('Retirer', () => enlever(p), { classe: 'mini', nom: `Retirer le remboursement du ${dateLongue(p.date)}` }))))),
    h('div', { classe: 'actions souples' },
      !d.soldee && bouton(dois ? 'Rembourser' : 'On m’a rendu', () => fenetreVersement(d, rendre), { classe: '', nom: dois ? `Rembourser ${d.nom}` : `${d.nom} m’a rendu` }),
      bouton('Modifier', () => fenetreDette(d, d.sens, rendre), { nom: `Modifier ${d.nom}` })));
}

const totalReste = (liste) => liste.reduce((t, d) => t + d.reste, 0);

// Résumé de l'accueil, seulement s'il y a quelque chose à suivre.
export function carteObjectifs() {
  const buts = etat.objectifs.map((o) => ({ o, p: progresObjectif(o, etat.operations, aujourdhui()) })).filter((x) => x.p.reste > 0).slice(0, 3);
  const dettes = dettesSuivies(etat).filter((d) => !d.soldee);
  const dois = totalReste(dettes.filter((d) => d.sens === 'dois'));
  const prete = totalReste(dettes.filter((d) => d.sens === 'prete'));
  if (!buts.length && !dettes.length) return null;
  return h('section', { classe: 'carte recentes' },
    h('div', { classe: 'rang' }, h('h2', {}, 'Objectifs et dettes'), h('a', { href: '#/objectifs' }, 'Tout voir')),
    buts.map(({ o, p }) => h('div', { classe: 'mini-but' }, h('div', { classe: 'rang petit' }, h('span', {}, o.nom), h('strong', {}, `${argent(p.acquis)} sur ${argent(o.cible)}`)), barre(p.pourcent, 'bleu'))),
    dois > 0 && h('div', { classe: 'rang' }, h('span', {}, 'Je dois encore'), h('strong', {}, argent(dois))),
    prete > 0 && h('div', { classe: 'rang' }, h('span', {}, 'On me doit encore'), h('strong', {}, argent(prete))));
}

export default function objectifs({ rendre }) {
  const dettes = dettesSuivies(etat);
  const groupe = (sens, titre, vide) => {
    const liste = dettes.filter((d) => d.sens === sens);
    const reste = totalReste(liste);
    return [h('div', { classe: 'rang' }, h('h2', {}, titre, reste > 0 && ` · ${argent(reste)}`), bouton('+ Ajouter', () => fenetreDette(null, sens, rendre), { nom: `Ajouter : ${titre.toLowerCase()}` })),
      liste.length ? liste.sort((a, b) => a.soldee - b.soldee || (a.echeance || '9').localeCompare(b.echeance || '9')).map((d) => carteDette(d, rendre)) : h('p', { classe: 'carte discret' }, vide)];
  };
  return [
    h('header', { classe: 'entete' }, h('h1', {}, 'Objectifs et dettes'), h('a', { classe: 'bouton leger', href: '#/bilan' }, 'Bilan')),
    h('div', { classe: 'reglages' },
      h('div', { classe: 'pile' },
        h('div', { classe: 'rang' }, h('h2', {}, 'Objectifs d’épargne'), bouton('+ Ajouter', () => fenetreObjectif(null, rendre), { nom: 'Ajouter un objectif' })),
        etat.objectifs.length ? etat.objectifs.map((o) => carteObjectif(o, rendre)) : h('p', { classe: 'carte discret' }, 'Fixe un but, par exemple 1 000 € pour ton fonds d’urgence, et suis ta progression.')),
      h('div', { classe: 'pile' },
        groupe('dois', 'Je dois', 'Aucune dette. Un prêt reçu noté dans « Saisie » apparaît ici tout seul.'),
        groupe('prete', 'On me doit', 'Personne ne te doit d’argent.'))),
  ];
}
