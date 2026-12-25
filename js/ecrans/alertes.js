import { etat, aujourdhui, categoriesActives, existe } from '../etat.js';
import { listeAlertes, simuler, moisDe } from '../calculs.js';
import { proposerCategorie } from '../proposition.js';
import { versetPour } from '../conseils.js';
import { h, argent, champ, point, dateLongue, lireMontant } from '../ui.js';
import { fenetrePayer } from './fixes.js';
import { fenetreDeplacer, peutCouvrir, carteReport, historique } from './deplacer.js';

const pourJours = (n) => (n <= 0 ? 'jusqu’à ce soir' : `pour ${n} jour${n > 1 ? 's' : ''}`);

function carteAlerte(a, bilan, rendre) {
  if (a.type === 'report') return carteReport(rendre);
  const l = a.ligne;
  const nom = l?.categorie.nom;
  let titre; let texte; let action = null;
  if (a.type === 'cumul') { titre = `Cumul dépassé de ${argent(a.montant)}`; texte = 'Tes dépenses dépassent tout ton budget disponible. Rien n’est bloqué, mais évite les achats qui peuvent attendre.'; }
  if (a.type === 'depasse') {
    titre = `${nom} dépassé de ${argent(-l.reste)}`;
    texte = a.couvert ? `Couvert par le cumul. Il reste ${argent(bilan.disponible)} au total.` : 'Ce dépassement n’est pas couvert par le cumul.';
    if (peutCouvrir(bilan, l.id) && !l.categorie.supprime) action = h('button', { type: 'button', classe: 'bouton danger', onclick: () => fenetreDeplacer(bilan.mois, l.id, rendre) }, `Couvrir les ${argent(-l.reste)}`);
  }
  if (a.type === 'limite') { titre = `${nom} : limite atteinte`; texte = 'Tout le montant prévu est utilisé.'; }
  if (a.type === 'attention') { titre = `${nom} à ${l.pourcent} %`; texte = `Il reste ${argent(l.reste)} ${pourJours(a.jours)}.`; }
  if (a.type === 'classer') { titre = `${a.nombre} opération${a.nombre > 1 ? 's' : ''} à classer`; texte = `${argent(a.montant)} sans catégorie.`; action = h('a', { classe: 'bouton leger', href: '#/operations/a-classer' }, 'Classer'); }
  if (a.type === 'echeance') { const { fixe, date } = a.echeance; titre = `${fixe.nom} : ${argent(fixe.montant)} à payer`; texte = `Échéance du ${dateLongue(date)}${date < aujourdhui() ? ', en retard' : ''}.`; action = h('button', { type: 'button', classe: 'bouton leger', onclick: () => fenetrePayer(a.echeance, rendre) }, 'C’est payé'); }
  if (a.type === 'dette') { const d = a.dette; titre = d.sens === 'dois' ? `${d.nom} : ${argent(d.reste)} à rendre` : `${d.nom} te doit ${argent(d.reste)}`; texte = `${d.sens === 'dois' ? 'À rendre' : 'Remboursement prévu'} avant le ${dateLongue(d.echeance)}${d.echeance < aujourdhui() ? ', en retard' : ''}.`; action = h('a', { classe: 'bouton leger', href: '#/objectifs' }, 'Voir'); }
  if (a.type === 'objectif') { titre = l.dime ? `Dîme : ${argent(l.reste)} à verser` : `${nom} : encore ${argent(l.reste)}`; texte = l.dime ? `${argent(l.depense)} versés sur ${argent(l.prevu)}.` : 'À mettre de côté d’ici la fin du mois pour atteindre ton objectif.'; }
  if (a.type === 'sauvegarde') { titre = 'Pense à ta sauvegarde'; texte = a.derniere ? `La dernière date du ${dateLongue(a.derniere)}.` : 'Tu n’as pas encore de sauvegarde. Si tu perds ton téléphone, tes données seraient perdues.'; action = h('a', { classe: 'bouton leger', href: '#/securite' }, 'Sauvegarder'); }
  return h('article', { classe: `carte alerte-${a.niveau} ${a.type === 'cumul' ? 'alerte-forte' : ''}` }, h('h2', {}, titre), h('p', { classe: 'petit' }, texte), action);
}

function simulateur(bilan) {
  const article = h('input', { autocomplete: 'off', maxlength: 60, placeholder: 'Exemple : chaussures', oninput: () => { deviner(); calculer(); } });
  const prix = h('input', { inputmode: 'decimal', autocomplete: 'off', placeholder: '0', oninput: () => calculer() });
  const cat = h('select', { onchange: () => { choisi = true; calculer(); } }, categoriesActives().map((c) => h('option', { value: c.id }, c.nom)));
  const reponse = h('div', { role: 'status' });
  const defaut = existe('plaisir') ? 'plaisir' : categoriesActives()[1]?.id;
  let choisi = false;
  cat.value = defaut;
  const deviner = () => { if (!choisi) cat.value = proposerCategorie(article.value, etat.memoire.mots, existe)?.categorieId || defaut; };

  function calculer() {
    reponse.replaceChildren();
    const v = lireMontant(prix.value);
    if (!v) return;
    const s = simuler(bilan, cat.value, v);
    const dire = (couleur, texte) => reponse.append(h('p', { classe: `reponse pastille ${couleur}` }, texte));
    if (!s) { dire('neutre', 'Ajoute d’abord un revenu pour ce mois.'); return; }
    const nom = s.ligne.categorie.nom;
    if (s.avis === 'non') dire('rouge', s.ligne.cumul ? `Mieux vaut attendre : le cumul serait dépassé de ${argent(-s.disponible)}.` : `Mieux vaut attendre : ${nom} dépasserait de ${argent(-s.reste)}, sans être couvert par le cumul.`);
    else if (s.avis === 'couvert') dire('orange', `Possible, mais ${nom} dépasserait de ${argent(-s.reste)}. Le cumul le couvre : il resterait ${argent(s.disponible)} au total.`);
    else if (s.avis === 'mais') dire('orange', `Oui, mais ${nom} passera à ${s.pourcent} %. Il restera ${argent(s.reste)}.`);
    else dire('vert', s.reste >= 0 ? `Oui. ${nom} passera à ${s.pourcent ?? 0} %. Il restera ${argent(s.reste)}.` : `Oui, ton objectif ${nom} sera dépassé : c’est une bonne nouvelle.${s.ligne.cumul ? ` Il resterait ${argent(s.disponible)} dans le cumul.` : ''}`);
  }

  return h('section', { classe: 'carte' }, h('h2', {}, 'Puis-je acheter ceci ?'),
    champ('Article', article), h('div', { classe: 'deux' }, champ('Prix (€)', prix), champ('Catégorie', cat)), reponse,
    h('p', { classe: 'petit' }, 'Simple simulation : rien n’est enregistré.'));
}

export default function alertes({ rendre }) {
  const jour = aujourdhui();
  const { bilan, alertes: liste } = listeAlertes(jour, etat);
  const verset = versetPour(liste.map((a) => (a.type === 'cumul' ? 'cumul' : a.ligne?.id)).filter(Boolean), jour);
  return [
    h('h1', {}, 'Alertes'),
    h('div', { classe: 'reglages' },
      h('div', { classe: 'pile' },
        liste.length ? liste.map((a) => carteAlerte(a, bilan, rendre)) : h('section', { classe: 'carte alerte-vert' }, h('h2', {}, point('#1f9d5b'), 'Aucune alerte'), h('p', { classe: 'petit' }, 'Tout est en ordre pour le moment.'))),
      h('div', { classe: 'pile' }, simulateur(bilan), historique(moisDe(jour), rendre),
        h('figure', { classe: 'verset' }, h('blockquote', {}, `« ${verset.texte} »`), h('figcaption', {}, verset.ref)))),
  ];
}
