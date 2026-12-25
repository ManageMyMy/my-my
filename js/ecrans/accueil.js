import { etat, aujourdhui, changerReglages } from '../etat.js';
import { bilanMois, conseilleParJour, listeAlertes, joursSansDepense, moisDe, moisPlus } from '../calculs.js';
import { DEVISES } from '../defauts.js';
import { h, argent, nomMois, choix, point, assurerTaux, essayer } from '../ui.js';
import { ligneOperation } from './operations.js';
import { fenetreDeplacer, peutCouvrir } from './deplacer.js';
import { carteEcheances } from './fixes.js';
import { carteObjectifs } from './objectifs.js';
import { carteVoyage } from './voyages.js';

let moisVu = null; // null = mois en cours

function jauge(l, bilan, rendre) {
  const { statut } = l;
  const objectif = l.categorie.sens === 'objectif';
  let detail = `${argent(l.depense)} sur ${argent(l.prevu)}`;
  let reste = l.reste >= 0 ? `Reste ${argent(l.reste)}` : `${objectif ? 'Au-delà de' : 'Dépassé de'} ${argent(-l.reste)}`;
  if (!bilan.actif) { detail = `${argent(l.depense)} ${objectif ? 'mis de côté' : 'dépensés'}`; reste = ''; }
  const depasse = !objectif && l.reste < 0 && bilan.actif;
  return h('article', { classe: 'carte jauge' },
    h('div', { classe: 'rang' },
      h('h2', {}, point(l.categorie.couleur), l.categorie.nom, l.categorie.supprime ? ' (supprimée)' : ''),
      h('span', { classe: `pastille ${statut.couleur}` }, statut.texte)),
    h('div', { classe: `barre ${statut.couleur}`, 'aria-hidden': 'true' }, h('span', { style: { width: `${Math.min(100, l.pourcent ?? (depasse ? 100 : 0))}%` } })),
    h('div', { classe: 'rang petit' }, h('span', {}, detail), l.pourcent !== null && h('strong', {}, `${l.pourcent} %`)),
    reste && h('p', { classe: 'petit' }, reste,
      depasse && l.cumul && (bilan.disponible >= 0 ? ' · couvert par le cumul' : ' · non couvert')),
    l.ajout !== 0 && h('p', { classe: 'petit' }, `Prévu ajusté de ${l.ajout > 0 ? '+' : '−'} ${argent(Math.abs(l.ajout))}`),
    depasse && !l.categorie.supprime && peutCouvrir(bilan, l.id) && h('button', { type: 'button', classe: 'bouton danger', onclick: () => fenetreDeplacer(bilan.mois, l.id, rendre) }, `Couvrir les ${argent(-l.reste)}`));
}

export default function accueil({ rendre }) {
  const jour = aujourdhui();
  const moisActuel = moisDe(jour);
  const mois = moisVu || moisActuel;
  const bilan = bilanMois(mois, etat);
  const conseille = conseilleParJour(bilan, jour);
  const debut = etat.operations.reduce((d, o) => (o.date < d ? o.date : d), etat.reglages.debut);
  const sans = joursSansDepense(bilan, etat.operations, jour, debut);
  const aller = (n) => { const m = moisPlus(mois, n); moisVu = m === moisActuel ? null : m; rendre(); };

  const infos = [];
  if (!bilan.actif) infos.push('Ajoute un revenu pour voir ton disponible et tes jauges.');
  else {
    const hors = bilan.lignes.filter((l) => !l.cumul).map((l) => l.categorie.nom.toLowerCase());
    if (hors.length) infos.push(`Hors ${new Intl.ListFormat('fr').format(hors)}`);
    if (conseille !== null) infos.push(`${argent(conseille)} par jour conseillés`);
  }
  if (mois === moisActuel || (mois < moisActuel && mois >= moisDe(debut))) infos.push(`${sans} jour${sans > 1 ? 's' : ''} sans dépense`);
  const depenseCumul = bilan.lignes.filter((l) => l.cumul).reduce((t, l) => t + l.depense, 0) + bilan.aClasser;

  const recentes = etat.operations.filter((o) => o.mois === mois).sort((a, b) => b.date.localeCompare(a.date) || b.creeLe.localeCompare(a.creeLe)).slice(0, 5);

  const nb = listeAlertes(jour, etat).alertes.length;
  const reporte = etat.reports.find((r) => r.mois === mois && r.vers !== 'aucun' && r.montant > 0);
  if (reporte) infos.push(`reste reporté ${reporte.vers === 'epargne' ? 'vers l’épargne' : 'au mois suivant'}`);

  return [
    h('header', { classe: 'entete' }, h('h1', {}, etat.reglages.prenom ? `Bonjour ${etat.reglages.prenom}` : 'Bonjour'),
      h('a', { classe: `bouton-alertes pastille ${nb ? 'orange' : 'vert'}`, href: '#/alertes' }, nb ? `Alertes · ${nb}` : 'Alertes'),
      h('a', { classe: 'bouton grand-ecran', href: '#/saisie' }, '+ Nouvelle opération')),
    // Dans Safari, les données ne suivent pas l'application installée : mieux vaut l'installer d'abord.
    navigator.standalone === false && h('section', { classe: 'carte alerte-bleu' }, h('h2', {}, 'Installe d’abord l’application'),
      h('p', { classe: 'petit' }, 'Dans Safari, touche Partager, puis « Sur l’écran d’accueil ». Ouvre ensuite l’application depuis son icône : c’est là que tes données seront gardées.')),
    h('div', { classe: 'accueil' },
      h('div', { classe: 'pile' },
        choix('Monnaie affichée', Object.entries(DEVISES).map(([id, d]) => [id, d.signe]), etat.reglages.devise,
          (id) => essayer(async () => { if (await assurerTaux(id)) { await changerReglages({ devise: id }); rendre(); } })),
        h('section', { classe: `heros ${bilan.actif && bilan.disponible < 0 ? 'alerte' : ''}` },
          h('div', { classe: 'rang' },
            h('button', { type: 'button', classe: 'fleche', 'aria-label': 'Mois précédent', onclick: () => aller(-1) }, '‹'),
            h('span', {}, nomMois(mois)),
            h('button', { type: 'button', classe: 'fleche', 'aria-label': 'Mois suivant', disabled: mois >= moisPlus(moisActuel, 1), onclick: () => aller(1) }, '›')),
          h('p', {}, bilan.actif ? (bilan.disponible < 0 ? 'Cumul dépassé' : 'Disponible (cumul)') : 'Dépensé'),
          h('p', { classe: 'geant' }, argent(bilan.actif ? bilan.disponible : depenseCumul)),
          h('p', {}, infos.join(' · '))),
        bilan.nbAClasser > 0 && h('a', { classe: 'carte lien-carte orange', href: '#/operations/a-classer' },
          h('strong', {}, `${bilan.nbAClasser} opération${bilan.nbAClasser > 1 ? 's' : ''} à classer`), h('span', {}, argent(bilan.aClasser))),
        mois === moisActuel && carteVoyage(),
        mois === moisActuel && carteEcheances(bilan, rendre),
        mois === moisActuel && carteObjectifs(),
        h('section', { classe: 'carte recentes' },
          h('div', { classe: 'rang' }, h('h2', {}, 'Dernières opérations'), h('a', { href: `#/operations/${mois}` }, 'Tout voir')),
          recentes.length ? h('ul', { classe: 'liste' }, recentes.map((o) => ligneOperation(o, true))) : h('p', { classe: 'discret' }, 'Aucune opération ce mois-ci.'))),
      h('div', { classe: 'jauges' }, bilan.lignes.map((l) => jauge(l, bilan, rendre)))),
  ];
}
