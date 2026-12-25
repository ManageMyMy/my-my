import { etat, aujourdhui, categoriesActives, repartitionActuelle, changerRepartition, appliquerModele, changerReglages } from '../etat.js';
import { moisDe, totalParts } from '../calculs.js';
import { DEVISES, MODELES } from '../defauts.js';
import { choixReport } from './deplacer.js';
import { h, champ, choix, point, nomMois, dateLongue, dire, essayer, confirmer, demanderTaux } from '../ui.js';

const memesParts = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].every((k) => (a[k] || 0) === (b[k] || 0));

function carteRepartition(rendre) {
  const rep = repartitionActuelle();
  const brouillon = { dime: rep.dime, parts: { ...rep.parts } };
  const total = h('strong', { role: 'status' });
  const enregistrer = h('button', { type: 'button', classe: 'bouton large', onclick: async () => {
    const ok = await essayer(() => changerRepartition(brouillon));
    if (ok) { dire('Répartition enregistrée'); rendre(); }
  } }, 'Enregistrer la répartition');

  function verifier() {
    const t = totalParts(brouillon.parts);
    total.className = t === 100 ? 'plus' : 'texte-danger';
    total.textContent = t === 100 ? 'Total 100 % ✓' : `Total ${t} % · ${t > 100 ? `${t - 100} de trop` : `il manque ${100 - t}`}`;
    enregistrer.disabled = t !== 100 || (brouillon.dime === rep.dime && memesParts(brouillon.parts, rep.parts));
  }

  function curseur(c, valeur, changer) {
    const barre = h('input', { type: 'range', min: 0, max: 100, step: 1, value: valeur, 'aria-label': `${c.nom}, en pourcentage`, style: { '--c': c.couleur, '--v': `${valeur}%` } });
    const nombre = h('input', { type: 'number', min: 0, max: 100, step: 1, value: valeur, inputmode: 'numeric', 'aria-label': `${c.nom}, nombre exact` });
    const maj = (source, autre) => () => {
      const v = Math.min(100, Math.max(0, Math.round(Number(source.value) || 0)));
      autre.value = v;
      barre.style.setProperty('--v', `${v}%`);
      changer(v); verifier();
    };
    barre.addEventListener('input', maj(barre, nombre));
    nombre.addEventListener('input', maj(nombre, barre));
    nombre.addEventListener('change', () => { nombre.value = barre.value; });
    return h('div', { classe: 'curseur' }, h('div', { classe: 'rang' }, h('span', {}, point(c.couleur), c.nom), h('span', { classe: 'pourcent' }, nombre, ' %')), barre);
  }

  const cats = categoriesActives();
  const dime = cats.find((c) => c.role === 'dime');
  verifier();
  return h('div', { classe: 'pile' },
    h('section', { classe: 'carte' }, h('h2', {}, 'Dîme (sur le revenu)'), curseur(dime, brouillon.dime, (v) => { brouillon.dime = v; })),
    h('section', { classe: 'carte' },
      h('div', { classe: 'rang' }, h('h2', {}, 'Répartition du reste'), total),
      cats.filter((c) => c.role !== 'dime').map((c) => curseur(c, brouillon.parts[c.id] || 0, (v) => { brouillon.parts[c.id] = v; })),
      h('p', { classe: 'petit' }, `S’applique à ${nomMois(moisDe(aujourdhui())).toLowerCase()} et aux mois suivants. Les mois passés ne changent pas.`),
      enregistrer));
}

function carteModeles(rendre) {
  const { parts } = repartitionActuelle();
  return h('section', { classe: 'carte' }, h('h2', {}, 'Modèles prêts'),
    MODELES.map((m) => {
      const p = m.parts;
      const texte = [p.essentiel, p.epargne, p.investissement, p.plaisir, p.dettes].join(' · ');
      return h('button', { type: 'button', classe: 'modele', 'aria-pressed': String(memesParts(p, parts)), onclick: async () => {
        const perso = categoriesActives().filter((c) => c.role !== 'dime' && !(c.id in p) && parts[c.id] > 0).map((c) => c.nom);
        const ok = await confirmer(`Appliquer « ${m.nom} » ?`,
          `Essentiel ${p.essentiel} %, Épargne ${p.epargne} %, Investissement ${p.investissement} %, Plaisir ${p.plaisir} %, Dettes ${p.dettes} %. Les mois passés ne changent pas.${perso.length ? ` Ces catégories passeront à 0 % : ${perso.join(', ')}.` : ''}`, 'Appliquer');
        if (ok && await essayer(async () => { await appliquerModele(m); return true; })) { dire('Modèle appliqué'); rendre(); }
      } }, h('span', {}, m.nom), h('small', {}, texte));
    }),
    h('p', { classe: 'petit' }, 'Ordre : Essentiel · Épargne · Investissement · Plaisir · Dettes'));
}

export default function reglages({ rendre }) {
  const prenom = h('input', { value: etat.reglages.prenom || '', maxlength: 30, autocomplete: 'given-name',
    onchange: () => essayer(async () => { await changerReglages({ prenom: prenom.value.trim() }); dire('Prénom enregistré'); }) });
  return [
    h('header', { classe: 'entete' }, h('h1', {}, 'Réglages'), h('a', { classe: 'bouton leger', href: '#/securite' }, 'Sécurité et sauvegarde')),
    h('div', { classe: 'reglages' },
      carteRepartition(rendre),
      h('div', { classe: 'pile' },
        carteModeles(rendre),
        h('a', { classe: 'bouton large', href: '#/categories' }, 'Gérer les catégories (+)'),
        h('a', { classe: 'bouton leger large', href: '#/fixes' }, 'Dépenses fixes et échéances'),
        h('a', { classe: 'bouton leger large', href: '#/objectifs' }, 'Objectifs et dettes'),
        h('a', { classe: 'bouton leger large', href: '#/voyages' }, 'Voyages'),
        choixReport(rendre),
        h('section', { classe: 'carte' }, h('h2', {}, 'Apparence'),
          choix('Apparence', [['clair', 'Clair'], ['sombre', 'Sombre'], ['auto', 'Auto'], ['vif', 'Vif']], etat.reglages.apparence,
            (a) => essayer(async () => { await changerReglages({ apparence: a }); rendre(); }))),
        h('section', { classe: 'carte' }, h('h2', {}, 'Taux de change pour 1 €'),
          Object.entries(DEVISES).filter(([id]) => id !== 'EUR').map(([id, d]) => {
            const t = etat.reglages.taux[id];
            return h('div', { classe: 'rang' },
              h('span', {}, d.nom, h('small', { classe: 'bloc' }, d.fixe ? 'Taux fixe' : t ? `Saisi le ${dateLongue(t.date)}` : 'Pas encore saisi')),
              h('span', { classe: 'rang serre' }, h('strong', {}, d.fixe || t ? `${String(d.fixe || t.valeur).replace('.', ',')} ${d.signe}` : '—'),
                !d.fixe && h('button', { type: 'button', classe: 'bouton mini', 'aria-label': `Modifier le taux : ${d.nom}`, onclick: () => demanderTaux(id).then((ok) => ok && rendre()) }, 'Modifier')));
          })),
        h('section', { classe: 'carte' }, champ('Mon prénom', prenom, 'Il reste sur cet appareil.')))),
  ];
}
