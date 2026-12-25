// Démarrage, menu et changement d'écran.
import { etat, charger, changerReglages, enregistrerDues, aujourdhui } from './etat.js';
import { h, fenetre, champ, dire, essayer } from './ui.js';
import { lireSecurite, securite as etatSecurite } from './securite.js';
import { ecouterAutresOnglets } from './stockage.js';
import { verrouiller, surveiller, estVerrouille } from './verrou.js';
import accueil from './ecrans/accueil.js';
import saisie from './ecrans/saisie.js';
import operations from './ecrans/operations.js';
import reglages from './ecrans/reglages.js';
import categories from './ecrans/categories.js';
import alertes from './ecrans/alertes.js';
import agenda from './ecrans/agenda.js';
import bilan from './ecrans/bilan.js';
import securite from './ecrans/securite.js';
import fixes from './ecrans/fixes.js';
import objectifs from './ecrans/objectifs.js';
import voyages from './ecrans/voyages.js';

const ECRANS = { accueil, saisie, operations, reglages, categories, alertes, agenda, bilan, securite, fixes, objectifs, voyages };
const MENU = [['accueil', 'Accueil'], ['saisie', 'Saisie'], ['agenda', 'Agenda'], ['bilan', 'Bilan'], ['reglages', 'Réglages']];
const PARENT = { categories: 'reglages', securite: 'reglages', fixes: 'agenda', objectifs: 'bilan', voyages: 'reglages', operations: 'accueil', alertes: 'accueil' };

const zone = document.getElementById('ecran');
const sombre = matchMedia('(prefers-color-scheme: dark)');
let jourAffiche;

function appliquerApparence() {
  const a = etat.reglages.apparence;
  document.documentElement.dataset.theme = a === 'auto' ? (sombre.matches ? 'sombre' : 'clair') : a;
  document.querySelector('meta[name=theme-color]').content = getComputedStyle(document.documentElement).getPropertyValue('--fond').trim();
}

const lireAdresse = () => {
  const [nom, ...params] = decodeURIComponent(location.hash.replace(/^#\/?/, '')).split('/');
  return { nom: ECRANS[nom] ? nom : 'accueil', params };
};

// Redessine l'écran en cours, sans perdre la position ni l'élément actif.
export function rendre({ nouveau = false } = {}) {
  const { nom, params } = lireAdresse();
  const haut = window.scrollY;
  const actif = document.activeElement;
  const cle = !nouveau && zone.contains(actif) ? [actif.tagName, actif.getAttribute('aria-label') || actif.textContent] : null;
  jourAffiche = aujourdhui();
  appliquerApparence();
  zone.className = `ecran-${nom}`;
  zone.replaceChildren(...[ECRANS[nom]({ params, rendre })].flat().filter(Boolean));
  const onglet = PARENT[nom] || nom;
  document.getElementById('menu').replaceChildren(
    h('p', { classe: 'marque' }, 'My-My'),
    ...MENU.map(([id, texte]) => h('a', { href: `#/${id}`, 'aria-current': id === onglet ? 'page' : null }, texte)),
    ...(etatSecurite().active ? [h('button', { type: 'button', classe: 'bouton leger grand-ecran menu-verrou', onclick: () => verrouiller().then(retour) }, 'Verrouiller')] : []));
  document.title = `${zone.querySelector('h1')?.textContent || 'Accueil'} · My-My`;
  if (nouveau) {
    window.scrollTo(0, 0);
    if (!zone.contains(document.activeElement)) { const t = zone.querySelector('h1'); if (t) { t.tabIndex = -1; t.focus({ preventScroll: true }); } }
  } else {
    window.scrollTo(0, haut);
    if (cle) [...zone.querySelectorAll(cle[0])].find((e) => (e.getAttribute('aria-label') || e.textContent) === cle[1])?.focus({ preventScroll: true });
  }
}

// L'application peut rester ouverte la nuit : on change de jour au retour, sauf en pleine saisie.
async function retour() {
  if (estVerrouille() || jourAffiche === aujourdhui() || enSaisie()) return;
  const n = await essayer(enregistrerDues);
  rendre();
  annoncer(n);
}

// Un écran de saisie en cours n'est jamais redessiné tout seul.
const enSaisie = () => { const { nom, params } = lireAdresse(); return nom === 'saisie' || (nom === 'fixes' && !!params[0]); };
const annoncer = (n) => { if (n) dire(n > 1 ? `${n} dépenses fixes enregistrées` : '1 dépense fixe enregistrée'); };

async function bienvenue() {
  const prenom = h('input', { autocomplete: 'given-name', maxlength: 30 });
  let restaurer = false;
  await fenetre({
    titre: 'Bienvenue',
    contenu: [h('p', {}, 'Comment veux-tu être appelé ? Ton prénom reste sur cet appareil, comme toutes tes données.'), champ('Prénom (facultatif)', prenom)],
    bouton: 'Commencer', sansAnnuler: true,
    valider: async () => { await changerReglages({ prenom: prenom.value.trim() }); },
    extra: { texte: 'J’ai déjà une sauvegarde', neutre: true, action: () => { restaurer = true; } },
  });
  if (restaurer) location.hash = '#/securite'; else rendre({ nouveau: true });
}

// Copie hors connexion et mises à jour. Désactivée pendant les essais sur le PC, pour toujours voir la dernière version.
async function installerHorsConnexion() {
  const essai = ['localhost', '127.0.0.1'].includes(location.hostname) && !new URLSearchParams(location.search).has('sw');
  if (!('serviceWorker' in navigator) || essai) return;
  let recharger = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (recharger) location.reload(); });
  const r = await navigator.serviceWorker.register('sw.js');
  const proposer = (sw) => {
    if (!sw || !navigator.serviceWorker.controller || document.getElementById('mise-a-jour')) return;
    document.body.append(h('div', { id: 'mise-a-jour', role: 'status' }, h('span', {}, 'Nouvelle version disponible'),
      h('button', { type: 'button', classe: 'bouton', onclick: () => { recharger = true; sw.postMessage('installer'); } }, 'Mettre à jour')));
  };
  proposer(r.waiting);
  r.addEventListener('updatefound', () => { const sw = r.installing; sw?.addEventListener('statechange', () => { if (sw.state === 'installed') proposer(sw); }); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) r.update().catch(() => {}); });
}

installerHorsConnexion().catch((e) => console.warn(e));

try {
  if (await lireSecurite()) await verrouiller();
  const dues = await charger();
  window.addEventListener('hashchange', () => { document.querySelectorAll('dialog:not(#verrou)').forEach((d) => d.close()); rendre({ nouveau: true }); });
  sombre.addEventListener('change', appliquerApparence);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) retour(); });
  surveiller(retour);
  ecouterAutresOnglets(async (quoi) => {
    if (quoi === 'securite') { location.reload(); return; }
    await charger();
    if (!enSaisie() && !document.querySelector('dialog')) rendre();
  });
  rendre({ nouveau: true });
  annoncer(dues);
  if (etat.reglages.prenom === null) await bienvenue();
} catch (e) {
  console.error(e);
  zone.replaceChildren(h('h1', {}, 'Impossible d’ouvrir tes données'),
    h('p', {}, 'Le navigateur refuse l’accès au stockage, ou les données sont abîmées. Quitte la navigation privée, puis recharge la page.'));
}
