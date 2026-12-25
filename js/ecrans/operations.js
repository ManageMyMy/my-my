import { etat, aujourdhui, categorie } from '../etat.js';
import { moisDe, moisPlus, versDate } from '../calculs.js';
import { DEVISES } from '../defauts.js';
import { h, argent, nombre, nomMois, nomJour, point } from '../ui.js';

export function ligneOperation(o, avecDate) {
  const c = categorie(o.categorieId);
  const entree = o.sens === 'entree';
  const parent = entree ? categorie('entrees') : c;
  const sous = parent?.sous.find((s) => s.id === o.sousCategorieId);
  let type = [c?.nom || 'À classer', sous?.nom].filter(Boolean).join(' · ');
  if (entree) type = `${sous?.nom || 'Entrée'}${o.nature === 'remboursement' ? ` → ${c?.nom || 'À classer'}` : ''}`;
  const details = [
    avecDate && versDate(o.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }),
    o.libelle && type,
    o.devise !== 'EUR' && `${nombre(o.montantDevise)} ${DEVISES[o.devise].signe}`,
    o.photo && 'reçu joint',
    o.mois !== moisDe(o.date) && `compté en ${nomMois(o.mois).toLowerCase()}`,
  ].filter(Boolean).join(' · ');
  return h('li', {}, h('a', { href: `#/saisie/${o.id}`, classe: 'operation' },
    point(entree ? '#1f9d5b' : c?.couleur || '#8a90a6'),
    h('span', { classe: 'operation-texte' }, h('span', {}, o.libelle || type), details && h('small', {}, details)),
    h('strong', { classe: entree ? 'plus' : '' }, `${entree ? '+' : '−'} ${argent(o.montant)}`)));
}

export default function operations({ params }) {
  const [filtre] = params;
  const seulement = filtre === 'a-classer';
  const mois = /^\d{4}-\d{2}$/.test(filtre || '') ? filtre : moisDe(aujourdhui());
  const visible = seulement
    ? (o) => (o.sens === 'depense' || o.nature === 'remboursement') && !categorie(o.categorieId)
    : (o) => o.mois === mois;
  const liste = etat.operations.filter(visible).sort((a, b) => b.date.localeCompare(a.date) || b.creeLe.localeCompare(a.creeLe));
  const jours = new Map();
  for (const o of liste) { if (!jours.has(o.date)) jours.set(o.date, []); jours.get(o.date).push(o); }

  return [
    h('header', { classe: 'entete' }, h('h1', {}, seulement ? 'À classer' : 'Opérations'), h('a', { classe: 'bouton', href: '#/saisie' }, '+ Ajouter')),
    seulement
      ? h('p', { classe: 'discret' }, 'Touche une opération pour lui choisir une catégorie.')
      : h('div', { classe: 'carte rang' },
        h('a', { classe: 'fleche', href: `#/operations/${moisPlus(mois, -1)}`, 'aria-label': 'Mois précédent' }, '‹'),
        h('strong', {}, nomMois(mois)),
        h('a', { classe: 'fleche', href: `#/operations/${moisPlus(mois, 1)}`, 'aria-label': 'Mois suivant' }, '›')),
    liste.length
      ? h('div', { classe: 'colonnes' }, [...jours].map(([j, ops]) => h('section', { classe: 'carte' }, h('h2', {}, nomJour(j)), h('ul', { classe: 'liste' }, ops.map((o) => ligneOperation(o))))))
      : h('p', { classe: 'carte discret' }, seulement ? 'Tout est classé.' : 'Aucune opération ce mois-ci.'),
  ];
}
