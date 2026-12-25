// Petits outils d'affichage partagés par tous les écrans.
import { etat, tauxDe, changerTaux } from './etat.js';
import { DEVISES } from './defauts.js';
import { depuisEuros, versDate, lireMontant } from './calculs.js';

// Crée un élément. Le texte est toujours inséré comme du texte, jamais comme du code.
export function h(balise, props = {}, ...enfants) {
  const el = document.createElement(balise);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style') for (const [p, val] of Object.entries(v)) el.style.setProperty(p, val);
    else if (k === 'classe') el.className = v;
    else if (['value', 'checked', 'disabled', 'required'].includes(k)) el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...enfants.flat(Infinity).filter((e) => e !== null && e !== undefined && e !== false));
  return el;
}

/* ---------- Formats ---------- */
export function nombre(centiemes) {
  const rond = centiemes % 100 === 0;
  return (centiemes / 100).toLocaleString('fr-FR', { minimumFractionDigits: rond ? 0 : 2, maximumFractionDigits: 2 });
}
export const euros = (c) => `${nombre(c)}\u00a0€`;
// Montant dans la monnaie choisie sur l'accueil.
export function argent(c) {
  const d = etat.reglages.devise;
  const taux = tauxDe(d);
  if (d === 'EUR' || !taux) return euros(c);
  let v = depuisEuros(c, taux);
  if (d === 'XOF') v = Math.round(v / 100) * 100;
  return `${nombre(v)}\u00a0${DEVISES[d].signe}`;
}
const majuscule = (t) => t[0].toUpperCase() + t.slice(1);
export const nomMois = (mois) => majuscule(versDate(mois).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }));
export const nomJour = (iso) => majuscule(versDate(iso).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }));
export const dateLongue = (iso) => versDate(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).replace(/^1 /, '1er ');

/* ---------- Messages et fenêtres ---------- */
let minuteur;
export function dire(texte) {
  const m = document.getElementById('message');
  m.textContent = texte;
  m.classList.add('visible');
  clearTimeout(minuteur);
  minuteur = setTimeout(() => m.classList.remove('visible'), 3500);
}

// Lance une action et montre l'erreur au lieu de l'ignorer.
export async function essayer(action) {
  try { return await action(); } catch (e) { console.error(e); dire(`Non enregistré : ${e.message || 'erreur inconnue'}`); return undefined; }
}

let compteur = 0;
// valider() peut renvoyer un texte d'erreur : la fenêtre reste alors ouverte.
export function fenetre({ titre, contenu = [], bouton = 'Enregistrer', danger, extra, valider, sansAnnuler }) {
  return new Promise((ok) => {
    // Fermeture immédiate : l'événement « close » du navigateur peut arriver en retard.
    const finir = (resultat) => { if (dlg.open) dlg.close(); dlg.remove(); ok(resultat); };
    const idTitre = `titre-${compteur += 1}`;
    const erreur = h('p', { classe: 'erreur', role: 'alert' });
    const principal = h('button', { classe: `bouton ${danger ? 'danger' : ''}`, type: 'submit' }, bouton);
    const dlg = h('dialog', { 'aria-labelledby': idTitre, onclose: () => finir(false), oncancel: (e) => { if (sansAnnuler) e.preventDefault(); } },
      h('form', {
        method: 'dialog',
        onsubmit: async (e) => {
          e.preventDefault();
          if (principal.disabled) return;
          principal.disabled = true;
          try {
            const souci = valider ? await valider() : null;
            if (typeof souci === 'string') { erreur.textContent = souci; return; }
            finir(true);
          } catch (x) { console.error(x); erreur.textContent = x.message || 'Une erreur est survenue.'; } finally { principal.disabled = false; }
        },
      },
      h('h2', { id: idTitre }, titre), contenu, erreur,
      h('div', { classe: 'actions' }, !sansAnnuler && h('button', { classe: 'bouton leger', type: 'button', onclick: () => finir(false) }, 'Annuler'), principal),
      extra && h('button', { classe: `bouton leger ${extra.neutre ? 'large' : 'texte-danger'}`, type: 'button', onclick: () => { finir(false); extra.action(); } }, extra.texte)));
    document.body.append(dlg);
    dlg.showModal();
  });
}

export const confirmer = (titre, texte, bouton, danger) => fenetre({ titre, contenu: [h('p', {}, texte)], bouton, danger });

/* ---------- Éléments ---------- */
export const champ = (nom, entree, aide) => h('label', { classe: 'champ' }, h('span', {}, nom), entree, aide && h('small', {}, aide));
export const point = (couleur) => h('span', { classe: 'point', style: { background: couleur }, 'aria-hidden': 'true' });

// Groupe de boutons dont un seul est choisi.
export function choix(nom, options, actuel, onchoix, classe = 'segments') {
  return h('div', { classe, role: 'group', 'aria-label': nom },
    options.map(([valeur, texte]) => h('button', { type: 'button', 'aria-pressed': String(valeur === actuel), onclick: () => onchoix(valeur) }, texte)));
}

export function interrupteur(nom, actif, onchange) {
  return h('input', { type: 'checkbox', role: 'switch', classe: 'interrupteur', checked: actif, 'aria-label': nom, onchange: (e) => onchange(e.target.checked, e.target) });
}

export const champMontant = (centimes) => h('input', { inputmode: 'decimal', autocomplete: 'off', placeholder: '0', value: centimes ? nombre(centimes).replace(/[\s\u202f\u00a0]/g, '') : '' });

/* ---------- Taux de change ---------- */

export async function demanderTaux(devise) {
  const d = DEVISES[devise];
  const connu = etat.reglages.taux[devise];
  const entree = h('input', { inputmode: 'decimal', value: connu ? String(connu.valeur).replace('.', ',') : '', placeholder: 'Exemple : 1,10', autocomplete: 'off' });
  return fenetre({
    titre: `Taux du ${d.nom}`,
    contenu: [h('p', {}, 'L’application n’utilise pas Internet : saisis le taux du jour. Tu pourras le modifier dans les réglages.'), champ(`Pour 1 €, combien de ${d.signe} ?`, entree)],
    valider: async () => {
      const v = /^\s*\d{1,6}([.,]\d{1,6})?\s*$/.test(entree.value) ? Number(entree.value.replace(',', '.')) : 0;
      if (!(v > 0)) return 'Saisis un nombre plus grand que zéro.';
      await changerTaux(devise, v);
      return null;
    },
  });
}
export const assurerTaux = async (devise) => !!tauxDe(devise) || demanderTaux(devise);
export { lireMontant };
