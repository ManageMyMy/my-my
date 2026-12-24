// Dépenses fixes : liste, formulaire, paiement et ajout au calendrier.
import { etat, aujourdhui, categorie, categoriesActives, sousActives, existe, enregistrerFixe, supprimerFixe, payerEcheance, ignorerEcheance } from '../etat.js';
import { coutMensuel, moisDe, prochaineEcheance, resteAPayer, versDate } from '../calculs.js';
import { proposerCategorie } from '../proposition.js';
import { creerIcs, RAPPELS } from '../calendrier.js';
import { donnerFichier } from '../sauvegarde.js';
import { h, argent, euros, nombre, champ, choix, point, interrupteur, fenetre, confirmer, dateLongue, dire, essayer, lireMontant } from '../ui.js';

const RYTHMES = { mois: 'Chaque mois', semaine: 'Chaque semaine', trimestre: 'Tous les 3 mois', annee: 'Chaque année', une: 'Une seule fois' };
const jourCourt = (iso) => versDate(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', ...(iso.slice(0, 4) === aujourdhui().slice(0, 4) ? {} : { year: 'numeric' }) });
const versChamp = (centimes) => nombre(centimes).replace(/[\s\u202f\u00a0]/g, '');
const champMontant = (centimes) => h('input', { inputmode: 'decimal', autocomplete: 'off', placeholder: '0', value: centimes ? versChamp(centimes) : '' });

/* ---------- Échéance ---------- */
export function fenetrePayer(e, rendre) {
  const auj = aujourdhui();
  const montant = champMontant(e.fixe.montant);
  const date = h('input', { type: 'date', value: e.date < auj ? e.date : auj, max: auj });
  return fenetre({
    titre: `${e.fixe.nom} : c’est payé ?`, bouton: 'Enregistrer',
    contenu: [h('p', {}, `Échéance du ${dateLongue(e.date)}.`), champ('Montant payé (€)', montant), champ('Payé le', date)],
    valider: async () => {
      const v = lireMontant(montant.value);
      if (!v) return 'Saisis un montant, par exemple 25 ou 25,50.';
      if (!date.value || date.value > aujourdhui()) return 'Choisis la date du paiement, au plus tard aujourd’hui.';
      await payerEcheance(e, { montant: v, date: date.value });
      return null;
    },
    extra: { texte: 'Ignorer cette fois', neutre: true, action: () => ignorer(e, rendre) },
  }).then((ok) => { if (ok) { dire(`${e.fixe.nom} enregistré`); rendre(); } });
}

async function ignorer(e, rendre) {
  if (!await confirmer('Ignorer cette échéance ?', `${e.fixe.nom}, le ${dateLongue(e.date)}. Rien ne sera enregistré pour cette date ; les suivantes restent prévues.`, 'Ignorer')) return;
  if (await essayer(() => ignorerEcheance(e))) { dire('Échéance ignorée'); rendre(); }
}

export function ligneEcheance(e, rendre) {
  const { fixe, date } = e;
  const retard = date < aujourdhui();
  return h('li', { classe: 'echeance' },
    h('a', { href: `#/fixes/${fixe.id}` }, point(categorie(fixe.categorieId)?.couleur || '#8a90a6'),
      h('span', { classe: 'operation-texte' }, h('span', {}, fixe.nom), h('small', {}, `${jourCourt(date)} · ${fixe.auto ? 'automatique' : retard ? 'en retard' : 'à confirmer'}`))),
    h('strong', {}, argent(fixe.montant)),
    !fixe.auto && h('button', { type: 'button', classe: 'bouton mini', 'aria-label': `Payer ${fixe.nom}, ${jourCourt(date)}`, onclick: () => fenetrePayer(e, rendre) }, 'Payer'));
}

// Carte de l'accueil : ce qui reste à payer et ce qu'il restera ensuite.
export function carteEcheances(bilan, rendre) {
  const r = resteAPayer(aujourdhui(), etat);
  if (!r.liste.length) return null;
  let suite = '';
  if (bilan.actif) suite = r.disponible < 0 ? `Une fois tout payé, il manquerait ${argent(-r.disponible)}.` : `Une fois tout payé, il resterait ${argent(r.disponible)}, soit ${argent(r.conseille)} par jour.`;
  return h('section', { classe: 'carte' },
    h('div', { classe: 'rang' }, h('h2', {}, `Encore ${argent(r.total)} à payer ce mois-ci`), h('a', { href: '#/fixes' }, 'Tout voir')),
    suite && h('p', { classe: r.disponible < 0 ? 'erreur' : 'petit' }, suite),
    h('ul', { classe: 'liste' }, r.liste.slice(0, 4).map((e) => ligneEcheance(e, rendre))),
    r.liste.length > 4 && h('p', { classe: 'petit' }, `Et ${r.liste.length - 4} autre${r.liste.length > 5 ? 's' : ''}.`));
}

/* ---------- Calendrier ---------- */
async function versCalendrier(fixe, date) {
  const rappel = h('select', {}, Object.entries(RAPPELS).map(([id, [nom]]) => h('option', { value: id }, nom)));
  const montrer = h('input', { type: 'checkbox', role: 'switch', classe: 'interrupteur' });
  let donne = false;
  await fenetre({
    titre: 'Ajouter à mon calendrier', bouton: 'Continuer',
    contenu: [h('p', {}, `${fixe.nom} · ${RYTHMES[fixe.rythme].toLowerCase()}, à partir du ${dateLongue(date)}.`), champ('Me le rappeler', rappel),
      h('label', { classe: 'rang' }, h('span', {}, 'Écrire le montant dans le calendrier'), montrer),
      h('p', { classe: 'petit' }, 'Choisis « Calendrier » s’il est proposé. Sinon, enregistre le fichier, puis ouvre-le pour l’ajouter. Si tu changes ou supprimes cette dépense plus tard, corrige aussi ton calendrier.')],
    valider: async () => {
      const ics = creerIcs(fixe, date, rappel.value, montrer.checked ? euros(fixe.montant) : '');
      donne = await donnerFichier(new File([ics], 'echeance.ics', { type: 'text/calendar' }));
      return donne ? null : 'Le fichier n’a pas été ajouté.';
    },
  });
  if (donne) dire('Fichier de calendrier prêt');
}

/* ---------- Formulaire ---------- */
function formulaire(ancienne, rendre) {
  const auj = aujourdhui();
  const prochaine = ancienne ? prochaineEcheance(ancienne, etat.operations) : null;
  const dateMontree = ancienne ? prochaine || ancienne.debut : auj;
  let auto = ancienne ? ancienne.auto : true;
  let choisie = !!ancienne;
  let sousId = ancienne?.sousCategorieId || null;

  const nom = h('input', { maxlength: 60, autocomplete: 'off', placeholder: 'Exemple : loyer', value: ancienne?.nom || '', oninput: () => {
    if (choisie) return;
    const p = proposerCategorie(nom.value, etat.memoire.mots, existe);
    cat.value = p?.categorieId || ''; sousId = p?.sousCategorieId || null; dessinerSous();
  } });
  const montant = champMontant(ancienne?.montant);
  const cat = h('select', { onchange: () => { choisie = true; sousId = null; dessinerSous(); } }, h('option', { value: '' }, 'À classer'), categoriesActives().map((c) => h('option', { value: c.id }, c.nom)));
  cat.value = existe(ancienne?.categorieId) ? ancienne.categorieId : '';
  const rythme = h('select', { onchange: () => dessinerDates() }, Object.entries(RYTHMES).map(([id, t]) => h('option', { value: id }, t)));
  rythme.value = ancienne?.rythme || 'mois';
  const date = h('input', { type: 'date', value: dateMontree, onchange: () => dessinerDates() });
  const fin = h('input', { type: 'date', value: ancienne?.fin || '' });
  const zoneSous = h('div');
  const zoneFin = h('div');
  const zoneMode = h('div');
  const aideDate = h('p', { classe: 'petit', 'aria-live': 'polite' });
  const aideMode = h('p', { classe: 'petit' });
  const erreur = h('p', { classe: 'erreur', role: 'alert' });
  const bouton = h('button', { type: 'submit', classe: 'bouton large' }, 'Enregistrer');

  function dessinerSous() {
    const c = categorie(cat.value);
    zoneSous.replaceChildren();
    if (!c) return;
    const s = h('select', { onchange: () => { sousId = s.value || null; choisie = true; } }, h('option', { value: '' }, 'Aucune'), sousActives(c).map((x) => h('option', { value: x.id }, x.nom)));
    s.value = sousActives(c).some((x) => x.id === sousId) ? sousId : '';
    zoneSous.append(champ('Sous-catégorie (facultatif)', s));
  }
  function dessinerDates() {
    zoneFin.replaceChildren(...(rythme.value === 'une' ? [] : [champ('Dernière échéance (facultatif)', fin, 'Utile pour un paiement en plusieurs fois.')]));
    const passee = date.value && date.value <= auj && !(ancienne && !prochaine);
    aideDate.textContent = !passee ? '' : auto ? 'Cette date est arrivée : la dépense sera enregistrée tout de suite.' : 'Cette date est arrivée : elle apparaîtra dans « à payer ».';
  }
  function dessinerMode() {
    zoneMode.replaceChildren(choix('Enregistrement', [[true, 'Automatique'], [false, 'Je confirme']], auto, (v) => { auto = v; dessinerMode(); dessinerDates(); }));
    aideMode.textContent = auto ? 'La dépense s’enregistre toute seule à sa date. Idéal pour un prélèvement.' : 'Une alerte te demande de confirmer. Idéal si le montant change, comme l’électricité.';
  }
  dessinerSous(); dessinerMode(); dessinerDates();

  async function valider(e) {
    e.preventDefault();
    if (bouton.disabled) return;
    const refuser = (texte, champFautif) => { erreur.textContent = texte; champFautif.focus(); };
    const n = nom.value.trim();
    const v = lireMontant(montant.value);
    const finChoisie = rythme.value === 'une' ? null : fin.value || null;
    // Le calendrier d'origine est gardé tant que ni le rythme ni la date ne changent.
    const dateChangee = !ancienne || date.value !== dateMontree || rythme.value !== ancienne.rythme;
    const premierDuMois = `${moisDe(auj)}-01`;
    if (!n) { refuser('Donne un nom à cette dépense.', nom); return; }
    if (!v) { refuser('Saisis un montant, par exemple 25 ou 25,50.', montant); return; }
    if (!date.value) { refuser('Choisis la date de la prochaine échéance.', date); return; }
    if (dateChangee && date.value < premierDuMois) { refuser(`Choisis une date à partir du ${dateLongue(premierDuMois)} : les mois passés ne changent pas.`, date); return; }
    if (finChoisie && finChoisie < date.value) { refuser('La dernière échéance doit être après la prochaine.', fin); return; }
    bouton.disabled = true;
    const nb = await essayer(() => enregistrerFixe({ ...(ancienne || {}), nom: n, montant: v, categorieId: cat.value || null, sousCategorieId: cat.value ? sousId : null,
      rythme: rythme.value, debut: dateChangee ? date.value : ancienne.debut, fin: finChoisie, auto }));
    bouton.disabled = false;
    if (nb === undefined) return;
    dire(nb ? `Enregistré · ${nb} dépense${nb > 1 ? 's' : ''} ajoutée${nb > 1 ? 's' : ''}` : 'Dépense fixe enregistrée');
    location.replace('#/fixes');
  }

  async function supprimer() {
    if (!await confirmer(`Supprimer « ${ancienne.nom} » ?`, 'Elle ne reviendra plus. Les dépenses déjà enregistrées restent dans ton historique.', 'Supprimer', true)) return;
    if (await essayer(async () => { await supprimerFixe(ancienne.id); return true; })) { dire('Dépense fixe supprimée'); location.replace('#/fixes'); }
  }

  return [
    h('header', { classe: 'entete' }, h('h1', {}, ancienne ? 'Modifier la dépense fixe' : 'Nouvelle dépense fixe'), h('a', { classe: 'bouton leger', href: '#/fixes' }, 'Retour')),
    h('form', { classe: 'saisie', onsubmit: valider, novalidate: true },
      h('div', { classe: 'pile' },
        h('section', { classe: 'carte' }, champ('Nom', nom), champ('Montant (€)', montant), champ('Catégorie', cat), zoneSous)),
      h('div', { classe: 'pile' },
        h('section', { classe: 'carte' }, champ('Rythme', rythme), champ(prochaine || !ancienne ? 'Prochaine échéance' : 'Échéance (terminée)', date), aideDate, zoneFin),
        h('section', { classe: 'carte' }, h('p', { classe: 'legende' }, 'Enregistrement'), zoneMode, aideMode),
        erreur, bouton,
        ancienne && h('p', { classe: 'petit' }, 'Un changement ne touche pas les dépenses déjà enregistrées.'),
        prochaine && h('button', { type: 'button', classe: 'bouton leger large', onclick: () => versCalendrier(ancienne, prochaine) }, 'Ajouter à mon calendrier'),
        prochaine && h('button', { type: 'button', classe: 'bouton leger large', onclick: () => ignorer({ fixe: ancienne, date: prochaine }, rendre) }, `Ignorer l’échéance du ${jourCourt(prochaine)}`),
        ancienne && h('button', { type: 'button', classe: 'bouton leger texte-danger', onclick: supprimer }, 'Supprimer'))),
  ];
}

/* ---------- Liste ---------- */
export default function fixes({ params, rendre }) {
  if (params[0]) {
    const ancienne = etat.fixes.find((f) => f.id === params[0]);
    if (!ancienne && params[0] !== 'nouvelle') return [h('h1', {}, 'Dépense fixe introuvable'), h('a', { classe: 'bouton', href: '#/fixes' }, 'Voir mes dépenses fixes')];
    return formulaire(ancienne || null, rendre);
  }
  const toutes = etat.fixes.map((fixe) => ({ fixe, date: prochaineEcheance(fixe, etat.operations) }));
  const actives = toutes.filter((x) => x.date).sort((a, b) => a.date.localeCompare(b.date) || a.fixe.nom.localeCompare(b.fixe.nom));
  const finies = toutes.filter((x) => !x.date);
  const carte = ({ fixe, date }) => {
    const c = categorie(fixe.categorieId);
    return h('section', { classe: 'carte' },
      h('div', { classe: 'rang' }, h('h2', {}, point(c?.couleur || '#8a90a6'), fixe.nom), h('strong', {}, argent(fixe.montant))),
      h('p', { classe: 'petit' }, `${RYTHMES[fixe.rythme]} · ${c && !c.supprime ? c.nom : 'À classer'} · ${fixe.auto ? 'automatique' : 'à confirmer'}`),
      h('p', {}, date ? `Prochaine : ${dateLongue(date)}${date < aujourdhui() ? ' (en retard)' : ''}` : 'Terminée'),
      h('div', { classe: 'actions' },
        date && !fixe.auto && h('button', { type: 'button', classe: 'bouton', 'aria-label': `Payer ${fixe.nom}`, onclick: () => fenetrePayer({ fixe, date }, rendre) }, 'Payer'),
        date && h('button', { type: 'button', classe: 'bouton leger', 'aria-label': `Ajouter ${fixe.nom} à mon calendrier`, onclick: () => versCalendrier(fixe, date) }, 'Calendrier'),
        h('a', { classe: 'bouton leger', href: `#/fixes/${fixe.id}`, 'aria-label': `Modifier ${fixe.nom}` }, 'Modifier')));
  };
  const cout = coutMensuel(actives.map((x) => x.fixe));
  return [
    h('header', { classe: 'entete' }, h('h1', {}, 'Dépenses fixes'), h('a', { classe: 'bouton', href: '#/fixes/nouvelle' }, '+ Ajouter')),
    actives.length
      ? cout > 0 && h('p', { classe: 'discret' }, `Environ ${argent(cout)} par mois en moyenne, sans compter les échéances uniques.`)
      : h('p', { classe: 'carte discret' }, 'Ajoute ton loyer, tes abonnements ou une facture à venir. L’application les enregistre à leur date, ou te demande de confirmer.'),
    actives.length > 0 && h('div', { classe: 'colonnes' }, actives.map(carte)),
    finies.length > 0 && h('h2', {}, 'Terminées'),
    finies.length > 0 && h('div', { classe: 'colonnes' }, finies.map(carte)),
  ];
}
