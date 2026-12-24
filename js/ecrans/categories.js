import { categorie, categoriesActives, sousActives, repartitionActuelle, creerCategorie, modifierCategorie, supprimerCategorie, changerCumul, ajouterSous, modifierSous } from '../etat.js';
import { COULEURS } from '../defauts.js';
import { h, champ, point, interrupteur, fenetre, essayer, dire } from '../ui.js';

const champNom = (valeur = '') => h('input', { value: valeur, maxlength: 40, autocomplete: 'off' });

function choixCouleur(actuelle) {
  const nom = `couleur-${Math.random()}`;
  const liste = COULEURS.includes(actuelle) ? COULEURS : [actuelle, ...COULEURS];
  const el = h('fieldset', { classe: 'couleurs' }, h('legend', {}, 'Couleur'),
    liste.map((c, i) => h('input', { type: 'radio', name: nom, value: c, checked: c === actuelle, 'aria-label': `Couleur ${i + 1}`, style: { '--c': c } })));
  return { el, valeur: () => el.querySelector('input:checked').value };
}

const choixType = (valeur) => {
  const s = h('select', {}, h('option', { value: 'limite' }, 'Limite à ne pas dépasser'), h('option', { value: 'objectif' }, 'Objectif à atteindre'));
  s.value = valeur;
  return s;
};
const dejaPris = (nom, sauf) => categoriesActives().some((c) => c.id !== sauf && c.nom.toLowerCase() === nom.toLowerCase());

export function fenetreCategorie(apres) {
  const { parts } = repartitionActuelle();
  const nom = champNom();
  const couleur = choixCouleur(COULEURS[6]);
  const type = choixType('limite');
  const part = h('input', { type: 'number', min: 0, max: 100, step: 1, value: 0, inputmode: 'numeric' });
  const source = h('select', {}, categoriesActives().filter((c) => parts[c.id] > 0).map((c) => h('option', { value: c.id }, `${c.nom} (${parts[c.id]} %)`)));
  let id;
  return fenetre({
    titre: 'Nouvelle catégorie', bouton: 'Créer',
    contenu: [champ('Nom', nom), couleur.el, champ('Type', type), champ('Part du revenu, hors dîme (%)', part, 'Laisse 0 si tu veux décider plus tard.'),
      champ('Prendre ces points dans', source, 'Le total reste ainsi à 100 %.')],
    valider: async () => {
      const n = nom.value.trim();
      const p = Number(part.value || 0);
      if (!n) return 'Donne un nom à la catégorie.';
      if (dejaPris(n)) return 'Ce nom existe déjà.';
      if (!Number.isInteger(p) || p < 0 || p > 100) return 'La part doit être un nombre entier entre 0 et 100.';
      if (p > (parts[source.value] || 0)) return `Il n’y a que ${parts[source.value] || 0} % à prendre dans cette catégorie.`;
      id = await creerCategorie({ nom: n, couleur: couleur.valeur(), sens: type.value, part: p, sourceId: source.value });
      return null;
    },
  }).then((ok) => { if (ok) { dire('Catégorie créée'); apres(id); } });
}

function modifier(c, rendre) {
  const nom = champNom(c.nom);
  const couleur = choixCouleur(c.couleur);
  const type = choixType(c.sens);
  return fenetre({
    titre: `Modifier « ${c.nom} »`,
    contenu: [champ('Nom', nom), couleur.el, c.role !== 'dime' && champ('Type', type)],
    valider: async () => {
      const n = nom.value.trim();
      if (!n) return 'Donne un nom à la catégorie.';
      if (dejaPris(n, c.id)) return 'Ce nom existe déjà.';
      await modifierCategorie(c, { nom: n, couleur: couleur.valeur(), ...(c.role === 'dime' ? {} : { sens: type.value }) });
      return null;
    },
    extra: c.role !== 'dime' && { texte: 'Supprimer cette catégorie', action: () => supprimer(c, rendre) },
  }).then((ok) => { if (ok) rendre(); });
}

function supprimer(c, rendre) {
  const points = repartitionActuelle().parts[c.id] || 0;
  const autres = categoriesActives().filter((x) => x.id !== c.id && x.role !== 'dime');
  if (!autres.length) { dire('Garde au moins une catégorie en plus de la dîme.'); return; }
  const vers = h('select', {}, autres.map((x) => h('option', { value: x.id }, x.nom)));
  fenetre({
    titre: `Supprimer « ${c.nom} » ?`, bouton: 'Supprimer', danger: true,
    contenu: [h('p', {}, 'Tes anciennes opérations et les mois passés sont gardés.'), points > 0 && champ(`Donner ses ${points} % à`, vers)],
    valider: () => supprimerCategorie(c, vers.value).then(() => null),
  }).then((ok) => { if (ok) { dire('Catégorie supprimée, historique gardé'); rendre(); } });
}

// s = null pour créer une sous-catégorie.
export function fenetreSous(c, s, apres) {
  const nom = champNom(s?.nom);
  let id = s?.id;
  return fenetre({
    titre: s ? 'Modifier la sous-catégorie' : `Nouvelle sous-catégorie · ${c.nom}`,
    bouton: s ? 'Enregistrer' : 'Ajouter',
    contenu: [champ('Nom', nom)],
    valider: async () => {
      const n = nom.value.trim();
      if (!n) return 'Donne un nom.';
      if (sousActives(c).some((x) => x.id !== s?.id && x.nom.toLowerCase() === n.toLowerCase())) return 'Ce nom existe déjà.';
      if (s) await modifierSous(c, s.id, { nom: n }); else id = await ajouterSous(c, n);
      return null;
    },
    extra: s && !s.fixe && {
      texte: 'Supprimer (l’historique est gardé)',
      action: () => essayer(async () => { await modifierSous(c, s.id, { supprime: true }); dire('Sous-catégorie supprimée, historique gardé'); apres(id); }),
    },
  }).then((ok) => { if (ok) apres(id); });
}

function carte(c, rep, rendre) {
  const entrees = c.role === 'entrees';
  const part = c.role === 'dime' ? rep.dime : rep.parts[c.id] || 0;
  return h('section', { classe: 'carte' },
    h('div', { classe: 'rang' },
      h('h2', {}, point(c.couleur), c.nom),
      !entrees && h('span', { classe: 'rang serre' }, h('span', {}, `${part} %`),
        h('button', { type: 'button', classe: 'bouton mini', 'aria-label': `Modifier ${c.nom}`, onclick: () => modifier(c, rendre) }, 'Modifier'))),
    !entrees && h('div', { classe: 'rang petit' }, h('span', {}, 'Inclure dans le cumul'),
      interrupteur(`Inclure ${c.nom} dans le cumul`, !!rep.cumul[c.id], (v) => essayer(() => changerCumul(c.id, v)).finally(() => rendre()))),
    h('div', { classe: 'puces' },
      sousActives(c).map((s) => h('button', { type: 'button', classe: 'puce', 'aria-label': `Modifier ${s.nom}`, onclick: () => fenetreSous(c, s, () => rendre()) }, s.nom)),
      h('button', { type: 'button', classe: 'puce pointille', 'aria-label': `Ajouter une sous-catégorie à ${c.nom}`, onclick: () => fenetreSous(c, null, () => rendre()) }, '+ Ajouter')));
}

export default function categories({ rendre }) {
  const rep = repartitionActuelle();
  return [
    h('header', { classe: 'entete' }, h('h1', {}, 'Catégories'), h('a', { classe: 'bouton leger', href: '#/reglages' }, 'Réglages')),
    h('p', { classe: 'discret' }, 'Touche une sous-catégorie pour la renommer ou la supprimer.'),
    h('div', { classe: 'colonnes' }, [...categoriesActives(), categorie('entrees')].map((c) => carte(c, rep, rendre))),
    h('button', { type: 'button', classe: 'bouton pointille large', onclick: () => fenetreCategorie(() => rendre()) }, '+ Ajouter une catégorie'),
  ];
}
