import { etat, aujourdhui } from '../etat.js';
import { agendaMois, jourPlus, joursDansMois, moisDe, moisPlus, versDate } from '../calculs.js';
import { h, argent, choix, nomMois, nomJour } from '../ui.js';
import { ligneOperation } from './operations.js';

let choisi = null; // jour touché ; null = aujourd'hui
const TEXTES = { vert: 'sous le conseillé', orange: 'jusqu’au double du conseillé', rouge: 'au-delà du double', neutre: 'autres opérations' };

export default function agenda({ rendre }) {
  const auj = aujourdhui();
  const jour = choisi || auj;
  const mois = moisDe(jour);
  const jours = agendaMois(mois, etat);
  const detail = jours[Number(jour.slice(8)) - 1];
  const aller = (date) => { choisi = date === auj ? null : date; rendre(); };
  const changerMois = (n) => { const m = moisPlus(mois, n); aller(m === moisDe(auj) ? auj : `${m}-01`); };
  const vides = (versDate(`${mois}-01`).getDay() + 6) % 7;

  // Les flèches du clavier passent d'un jour à l'autre.
  const clavier = (e) => {
    const n = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (!n || !e.target.dataset.date) return;
    e.preventDefault();
    const d = jourPlus(e.target.dataset.date, n);
    aller(d);
    document.querySelector(`[data-date="${d}"]`)?.focus();
  };

  const operations = [...detail.operations].sort((a, b) => b.creeLe.localeCompare(a.creeLe));
  return [
    h('header', { classe: 'entete' }, h('h1', {}, `Agenda · ${nomMois(mois).toLowerCase()}`)),
    h('div', { classe: 'agenda' },
      h('section', { classe: 'carte' },
        h('div', { classe: 'rang' },
          h('button', { type: 'button', classe: 'fleche', 'aria-label': 'Mois précédent', onclick: () => changerMois(-1) }, '‹'),
          choix('Raccourcis', [[auj, 'Aujourd’hui'], [jourPlus(auj, -1), 'Hier']], jour, aller, 'segments remplir'),
          h('button', { type: 'button', classe: 'fleche', 'aria-label': 'Mois suivant', onclick: () => changerMois(1) }, '›')),
        h('div', { classe: 'calendrier', role: 'group', 'aria-label': nomMois(mois), onkeydown: clavier },
          ['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((j) => h('span', { classe: 'jour-nom', 'aria-hidden': 'true' }, j)),
          Array.from({ length: vides }, () => h('span', { 'aria-hidden': 'true' })),
          jours.map((j) => h('button', {
            type: 'button', classe: `jour ${j.date === auj ? 'aujourdhui' : ''}`, 'data-date': j.date, 'aria-pressed': String(j.date === jour), 'aria-current': j.date === auj ? 'date' : null,
            'aria-label': `${nomJour(j.date)}${j.depense ? `, ${argent(j.depense)}` : ''}${j.couleur ? `, ${TEXTES[j.couleur]}` : ''}`, onclick: () => aller(j.date),
          }, h('span', {}, String(Number(j.date.slice(8)))), h('i', { classe: `rond ${j.couleur || 'aucun'}` }), j.depense > 0 && h('small', { classe: 'grand-ecran' }, argent(j.depense))))),
        h('ul', { classe: 'legendes' }, Object.entries(TEXTES).map(([c, t]) => h('li', {}, h('i', { classe: `rond ${c}` }), t)))),
      h('div', { classe: 'pile' },
        h('section', { classe: 'carte' },
          h('h2', {}, nomJour(jour)),
          detail.depense > 0 && h('p', {}, h('strong', {}, `${argent(detail.depense)} dépensés`),
            detail.conseille !== null && h('span', { classe: 'petit' }, ` · conseillé ce jour-là : ${argent(detail.conseille)}`)),
          detail.couleur && detail.couleur !== 'neutre' && h('p', {}, h('span', { classe: `pastille ${detail.couleur}` }, TEXTES[detail.couleur])),
          operations.length ? h('ul', { classe: 'liste' }, operations.map((o) => ligneOperation(o))) : h('p', { classe: 'petit' }, 'Aucune opération ce jour-là.'),
          h('a', { classe: 'bouton leger', href: `#/saisie/nouveau/${jour}` }, '+ Ajouter à cette date')),
        h('p', { classe: 'petit' }, 'La couleur compare tes dépenses du jour au montant conseillé. Dîme, épargne et investissement ne comptent pas.'))),
  ];
}
