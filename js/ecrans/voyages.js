// Mode voyage : monnaie locale à la saisie, total et budget du voyage.
import { etat, aujourdhui, enregistrerVoyage, supprimerVoyage, tauxDe } from '../etat.js';
import { depuisEuros, totalVoyage, voyageDu } from '../calculs.js';
import { DEVISES } from '../defauts.js';
import { h, argent, assurerTaux, champ, champMontant, confirmer, dateLongue, demanderTaux, dire, essayer, euros, fenetre, lireMontant, nombre, point } from '../ui.js';
import { ligneOperation } from './operations.js';

const texteTaux = (devise) => {
  const d = DEVISES[devise];
  const t = etat.reglages.taux[devise];
  if (d.fixe) return `1 € = ${String(d.fixe).replace('.', ',')} ${d.signe} (taux fixe)`;
  return t ? `1 € = ${String(t.valeur).replace('.', ',')} ${d.signe}, saisi le ${dateLongue(t.date)}` : 'Taux à saisir';
};
// Les montants saisis sur place sont repris tels quels ; seuls les autres sont convertis.
function local(operations, devise) {
  if (devise === 'EUR' || !operations.length || !tauxDe(devise)) return '';
  const total = operations.reduce((t, o) => t + (o.devise === devise ? o.montantDevise : depuisEuros(o.montant, tauxDe(devise))), 0);
  const exact = operations.every((o) => o.devise === devise);
  return `${exact ? '' : 'environ '}${nombre(exact ? total : Math.round(total / 100) * 100)}\u00a0${DEVISES[devise].signe}`;
}

function fenetreVoyage(v, rendre) {
  const auj = aujourdhui();
  const nom = h('input', { maxlength: 40, autocomplete: 'off', placeholder: 'Exemple : Dakar', value: v?.nom || '' });
  const devise = h('select', {}, Object.entries(DEVISES).map(([id, d]) => h('option', { value: id }, `${d.nom} (${d.signe})`)));
  devise.value = v?.devise || 'XOF';
  const debut = h('input', { type: 'date', value: v?.debut || auj });
  const fin = h('input', { type: 'date', value: v?.fin || '' });
  const budget = champMontant(v?.budget);
  return fenetre({
    titre: v ? 'Modifier le voyage' : 'Nouveau voyage',
    contenu: [champ('Nom', nom), champ('Monnaie sur place', devise, 'Autre monnaie : elle n’est pas encore proposée, saisis alors tes dépenses en euros.'),
      h('div', { classe: 'moities' }, champ('Du', debut), champ('Au', fin)), champ('Budget prévu en euros (facultatif)', budget)],
    valider: async () => {
      const n = nom.value.trim();
      if (!n) return 'Donne un nom au voyage.';
      if (!debut.value || !fin.value) return 'Choisis les deux dates.';
      if (fin.value < debut.value) return 'Le retour doit être après le départ.';
      const autre = etat.voyages.find((x) => x.id !== v?.id && x.debut <= fin.value && x.fin >= debut.value);
      if (autre) return `Ces dates touchent le voyage « ${autre.nom} ».`;
      const b = budget.value.trim() ? lireMontant(budget.value) : null;
      if (budget.value.trim() && !b) return 'Le budget n’est pas lisible. Exemple : 800';
      if (!await assurerTaux(devise.value)) return 'Il faut un taux pour convertir cette monnaie en euros.';
      await enregistrerVoyage({ ...(v || {}), nom: n, devise: devise.value, debut: debut.value, fin: fin.value, budget: b });
      return null;
    },
    extra: v && { texte: 'Supprimer ce voyage', action: async () => {
      if (await confirmer(`Supprimer « ${v.nom} » ?`, 'Le regroupement disparaît. Toutes tes dépenses restent dans ton budget.', 'Supprimer', true)
        && await essayer(async () => { await supprimerVoyage(v.id); return true; })) { dire('Voyage supprimé'); rendre(); }
    } },
  }).then((ok) => { if (ok) { dire('Voyage enregistré'); rendre(); } });
}

const etatVoyage = (v, t) => (t.avenir ? ['neutre', `Départ dans ${t.avenir} jour${t.avenir > 1 ? 's' : ''}`] : t.fini ? ['neutre', 'Terminé'] : ['vert', `Jour ${t.jour} sur ${t.jours}`]);

function resume(v, t) {
  const enPlus = local(t.operations, v.devise);
  return [
    h('p', {}, h('strong', {}, `${euros(t.total)} dépensés`), enPlus && ` · ${enPlus}`),
    v.budget && h('div', { classe: `barre ${t.couleur}`, 'aria-hidden': 'true' }, h('span', { style: { width: `${Math.min(100, t.pourcent)}%` } })),
    v.budget && h('p', { classe: t.reste < 0 ? 'erreur' : 'petit' }, t.reste < 0 ? `Budget de ${euros(v.budget)} dépassé de ${euros(-t.reste)}.`
      : `Reste ${euros(t.reste)} sur ${euros(v.budget)}${t.parJour !== null ? `, soit ${euros(t.parJour)} par jour` : ''}.`),
  ];
}

// Carte de l'accueil, pendant le voyage seulement.
export function carteVoyage() {
  const v = voyageDu(aujourdhui(), etat.voyages);
  if (!v) return null;
  const t = totalVoyage(v, etat.operations, aujourdhui());
  return h('section', { classe: 'carte alerte-bleu' },
    h('div', { classe: 'rang' }, h('h2', {}, `Voyage · ${v.nom}`), h('a', { href: '#/voyages' }, 'Voir')),
    h('p', { classe: 'petit' }, `Jour ${t.jour} sur ${t.jours}${v.devise !== 'EUR' ? ` · saisie en ${DEVISES[v.devise].signe}` : ''}`), resume(v, t));
}

function carte(v, rendre) {
  const t = totalVoyage(v, etat.operations, aujourdhui());
  const [couleur, texte] = etatVoyage(v, t);
  return h('section', { classe: 'carte' },
    h('div', { classe: 'rang' }, h('h2', {}, v.nom), h('span', { classe: `pastille ${couleur}` }, texte)),
    h('p', { classe: 'petit' }, `Du ${dateLongue(v.debut)} au ${dateLongue(v.fin)}`), resume(v, t),
    v.devise !== 'EUR' && h('div', { classe: 'rang petit' }, h('span', {}, texteTaux(v.devise)),
      !DEVISES[v.devise].fixe && h('button', { type: 'button', classe: 'bouton mini', 'aria-label': `Modifier le taux : ${DEVISES[v.devise].nom}`, onclick: () => demanderTaux(v.devise).then((ok) => ok && rendre()) }, 'Changer le taux')),
    t.operations.length > 0 && h('details', {}, h('summary', {}, h('span', {}, `${t.operations.length} dépense${t.operations.length > 1 ? 's' : ''}`)),
      h('div', { classe: 'par-categorie' }, t.categories.map(({ id, montant }) => { const c = etat.categories.find((x) => x.id === id); return h('div', { classe: 'rang petit' }, h('span', {}, point(c?.couleur || '#8a90a6'), c?.nom || 'À classer'), h('strong', {}, argent(montant))); })),
      h('ul', { classe: 'liste' }, t.operations.map((o) => ligneOperation(o, true)))),
    h('div', { classe: 'actions souples' },
      !t.avenir && h('a', { classe: 'bouton', href: `#/saisie/nouveau/${t.fini ? v.fin : aujourdhui()}` }, '+ Dépense'),
      h('button', { type: 'button', classe: 'bouton leger', 'aria-label': `Modifier ${v.nom}`, onclick: () => fenetreVoyage(v, rendre) }, 'Modifier')));
}

export default function voyages({ rendre }) {
  const liste = [...etat.voyages].sort((a, b) => b.debut.localeCompare(a.debut));
  return [
    h('header', { classe: 'entete' }, h('h1', {}, 'Voyages'), h('button', { type: 'button', classe: 'bouton', onclick: () => fenetreVoyage(null, rendre) }, '+ Ajouter')),
    h('p', { classe: 'discret' }, 'Pendant un voyage, la saisie s’ouvre dans la monnaie locale et chaque dépense est convertie en euros.'),
    liste.length ? h('div', { classe: 'colonnes' }, liste.map((v) => carte(v, rendre))) : h('p', { classe: 'carte discret' }, 'Ajoute ton prochain voyage : monnaie, dates et budget.'),
  ];
}
