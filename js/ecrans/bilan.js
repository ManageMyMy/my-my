import { etat, aujourdhui, categoriesActives } from '../etat.js';
import { bilanMois, bilanPeriode, evolution, periode, periodeVoisine, moisDe, moisPlus, versDate } from '../calculs.js';
import { conseilsDuMois } from '../conseils.js';
import { feuillesExport, fichierExcel } from '../excel.js';
import { donnerFichier } from '../sauvegarde.js';
import { h, argent, champ, choix, dire, fenetre, nomMois, nomJour, point } from '../ui.js';

let type = 'mois';
let date = null; // null = période en cours
let suivi = ''; // catégorie de l'évolution ; vide = dépenses
const GRIS = '#8a90a6';

const court = (iso, options) => versDate(iso).toLocaleDateString('fr-FR', options);
const TITRES = {
  jour: (p) => nomJour(p.de),
  semaine: (p) => `Du ${court(p.de, { day: 'numeric', month: 'short' })} au ${court(p.a, { day: 'numeric', month: 'short', year: 'numeric' })}`,
  mois: (p) => nomMois(moisDe(p.de)),
  annee: (p) => p.de.slice(0, 4),
};
const ETIQUETTES = {
  jour: (d) => court(d, { weekday: 'short', day: 'numeric' }), semaine: (d) => court(d, { day: 'numeric', month: 'short' }),
  mois: (d) => court(d, { month: 'short' }), annee: (d) => d.slice(0, 4),
};

function svg(balise, attributs, ...enfants) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', balise);
  for (const [k, v] of Object.entries(attributs)) el.setAttribute(k, v);
  el.append(...enfants);
  return el;
}

function anneau(lignes, total) {
  const positives = lignes.filter((l) => l.montant > 0);
  const somme = positives.reduce((t, l) => t + l.montant, 0);
  const tour = 2 * Math.PI * 42;
  const ecart = positives.length > 1 ? 1.4 : 0;
  let debut = 0;
  const arcs = positives.map((l) => {
    const longueur = l.montant / somme * tour;
    const arc = svg('circle', { cx: 60, cy: 60, r: 42, fill: 'none', stroke: l.categorie?.couleur || GRIS, 'stroke-width': 18,
      'stroke-dasharray': `${Math.max(0.6, longueur - ecart)} ${tour}`, 'stroke-dashoffset': -debut });
    arc.append(svg('title', {}, `${l.categorie?.nom || 'À classer'} : ${argent(l.montant)} (${Math.round(l.montant / somme * 100)} %)`));
    debut += longueur;
    return arc;
  });
  return h('div', { classe: 'anneau' },
    svg('svg', { viewBox: '0 0 120 120', role: 'img', 'aria-label': 'Répartition par catégorie, détaillée à côté' }, svg('g', { transform: 'rotate(-90 60 60)' }, ...arcs)),
    h('div', { classe: 'anneau-centre' }, h('strong', {}, argent(total)), h('small', {}, 'utilisés')));
}

function barres(points) {
  const max = Math.max(1, ...points.map((p) => p.montant));
  return h('ol', { classe: 'barres' }, points.map((p, i) => h('li', { title: `${ETIQUETTES[type](p.de)} : ${argent(p.montant)}` },
    h('strong', {}, argent(p.montant)),
    h('span', { classe: `colonne ${i === points.length - 1 ? 'derniere' : ''}`, style: { height: `${Math.max(0, p.montant) / max * 110}px` } }),
    h('small', {}, ETIQUETTES[type](p.de)))));
}

function detail(b) {
  return h('section', { classe: 'carte' }, h('h2', {}, 'Détail'),
    b.lignes.length ? b.lignes.map((l) => h('details', {},
      h('summary', {}, h('span', {}, point(l.categorie?.couleur || GRIS), l.categorie?.nom || 'À classer'), h('strong', {}, argent(l.montant))),
      h('ul', {}, l.sous.map((s) => h('li', { classe: 'rang petit' }, h('span', {}, s.nom), h('span', {}, argent(s.montant)))))))
      : h('p', { classe: 'petit' }, 'Aucune dépense sur cette période.'),
    b.lignes.length > 0 && h('p', { classe: 'petit' }, 'Touche une catégorie pour voir ses sous-catégories.'));
}

async function exporter(d) {
  const annee = d.slice(0, 4);
  const options = { ...(type === 'annee' ? {} : { [type]: TITRES[type](periode(type, d)) }), annee: `Année ${annee}`, tout: 'Toutes mes opérations' };
  const quoi = h('select', {}, Object.entries(options).map(([id, texte]) => h('option', { value: id }, texte)));
  let donne = false;
  await fenetre({
    titre: 'Exporter vers Excel', bouton: 'Créer le fichier',
    contenu: [champ('Période', quoi), h('p', { classe: 'avertissement' }, 'Ce fichier n’est pas chiffré : toute personne qui l’ouvre peut lire tes montants. Range-le en lieu sûr.'),
      h('p', { classe: 'petit' }, 'Il s’ouvre avec Excel, Numbers ou Google Sheets. Pour restaurer tes données, il faut une sauvegarde, pas ce fichier.')],
    valider: async () => {
      const t = quoi.value;
      const nom = `my-my-${t === 'tout' ? 'tout' : t === 'annee' ? annee : t === 'mois' ? d.slice(0, 7) : periode(t, d).de}.xlsx`;
      donne = await donnerFichier(fichierExcel(nom, feuillesExport(t, d, options[t], etat)));
      return donne ? null : 'Le fichier n’a pas été enregistré.';
    },
  });
  if (donne) dire('Fichier Excel créé');
}

export default function bilan({ rendre }) {
  const auj = aujourdhui();
  const d = date || auj;
  const p = periode(type, d);
  const b = bilanPeriode(type, d, etat);
  const actuelle = periode(type, auj).de;
  const aller = (n) => { const v = periodeVoisine(type, d, n); date = periode(type, v).de === actuelle ? null : v; rendre(); };
  const cats = categoriesActives();
  if (suivi && !cats.some((c) => c.id === suivi)) suivi = '';
  const select = h('select', { 'aria-label': 'Évolution à afficher', onchange: () => { suivi = select.value; rendre(); } }, h('option', { value: '' }, 'Dépenses'), cats.map((c) => h('option', { value: c.id }, c.nom)));
  select.value = suivi;

  let conseils = null;
  if (type === 'mois') {
    const mois = moisDe(p.de);
    const liste = conseilsDuMois(bilanMois(mois, etat), bilanMois(moisPlus(mois, -1), etat), mois < moisDe(auj), argent);
    conseils = h('section', { classe: 'carte' }, h('h2', {}, `Conseils · ${nomMois(mois).toLowerCase()}`), h('ul', { classe: 'conseils' }, liste.map((c) => h('li', {}, c))));
  }

  return [
    h('header', { classe: 'entete' }, h('h1', {}, 'Bilan'), h('a', { classe: 'bouton leger', href: '#/objectifs' }, 'Objectifs et dettes')),
    choix('Période', [['jour', 'Jour'], ['semaine', 'Semaine'], ['mois', 'Mois'], ['annee', 'Année']], type, (t) => { type = t; rendre(); }),
    h('div', { classe: 'carte rang' },
      h('button', { type: 'button', classe: 'fleche', 'aria-label': 'Période précédente', onclick: () => aller(-1) }, '‹'),
      h('strong', {}, TITRES[type](p)),
      h('button', { type: 'button', classe: 'fleche', 'aria-label': 'Période suivante', disabled: p.de >= (type === 'mois' ? `${moisPlus(moisDe(auj), 1)}-01` : actuelle), onclick: () => aller(1) }, '›')),
    h('div', { classe: 'bilan' },
      h('section', { classe: 'carte' },
        h('h2', {}, `${argent(b.depenses)} dépensés`),
        h('p', { classe: 'petit' }, `Revenus : ${argent(b.revenu)} · Avec dîme, épargne et investissement : ${argent(b.utilises)}`),
        b.lignes.some((l) => l.montant > 0) ? h('div', { classe: 'repartition' }, anneau(b.lignes, b.utilises),
          h('ul', { classe: 'legende-montants' }, b.lignes.map((l) => h('li', { classe: 'rang' }, h('span', {}, point(l.categorie?.couleur || GRIS), l.categorie?.nom || 'À classer'), h('strong', {}, argent(l.montant))))))
          : h('p', { classe: 'petit' }, 'Le graphique apparaîtra dès ta première dépense.'),
        etat.operations.length > 0 && h('button', { type: 'button', classe: 'bouton leger', onclick: () => exporter(d) }, 'Exporter vers Excel')),
      h('section', { classe: 'carte' }, h('div', { classe: 'rang' }, h('h2', {}, 'Évolution'), select), barres(evolution(type, d, suivi || null, etat))),
      detail(b), conseils),
  ];
}
