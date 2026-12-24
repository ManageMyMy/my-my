// Couvrir un dépassement, déplacer un montant, reporter le reste du mois.
import { etat, aujourdhui, categorie, enregistrerMouvement, annulerMouvement, enregistrerReport, changerReglages } from '../etat.js';
import { bilanMois, reportAFaire, moisDe, moisPlus } from '../calculs.js';
import { h, champ, choix, fenetre, confirmer, euros, nombre, nomMois, dateLongue, dire, essayer, lireMontant } from '../ui.js';

// Les catégories du cumul d'abord, puis celles qui ont le plus de reste.
const sources = (bilan, sauf) => bilan.lignes.filter((l) => l.id !== sauf && l.reste > 0)
  .sort((a, b) => Number(b.cumul) - Number(a.cumul) || Number(a.id === 'investissement') - Number(b.id === 'investissement') || b.reste - a.reste);

export const peutCouvrir = (bilan, id) => sources(bilan, id).length > 0;

// couvrirId : catégorie dépassée. Sans elle, c'est un déplacement libre.
export async function fenetreDeplacer(mois, couvrirId, apres) {
  const bilan = bilanMois(mois, etat);
  const depassee = couvrirId ? bilan.lignes.find((l) => l.id === couvrirId) : null;
  const possibles = sources(bilan, couvrirId);
  if (!possibles.length) { dire('Aucune catégorie n’a de reste à déplacer.'); return; }
  const de = h('select', {}, possibles.map((l) => h('option', { value: l.id }, `${l.categorie.nom} · reste ${euros(l.reste)}${l.cumul ? '' : ' (hors cumul)'}`)));
  const vers = h('select', {}, bilan.lignes.filter((l) => !l.categorie.supprime).map((l) => h('option', { value: l.id }, l.categorie.nom)));
  const montant = h('input', { inputmode: 'decimal', autocomplete: 'off', placeholder: '0' });
  const ligneDe = () => possibles.find((l) => l.id === de.value);
  if (depassee) {
    const proposer = () => { montant.value = nombre(Math.min(-depassee.reste, ligneDe().reste)).replace(/\s/g, ''); };
    de.addEventListener('change', proposer);
    proposer();
  } else {
    const rouge = bilan.lignes.find((l) => l.reste < 0 && !l.categorie.supprime);
    vers.value = (rouge && rouge.id !== de.value ? rouge : bilan.lignes.find((l) => l.id !== de.value && !l.categorie.supprime))?.id || '';
  }

  let choisi;
  const ok = await fenetre({
    titre: depassee ? `Couvrir ${euros(-depassee.reste)} · ${depassee.categorie.nom}` : 'Déplacer un montant',
    bouton: depassee ? 'Couvrir' : 'Déplacer',
    contenu: [champ('Prendre dans', de), !depassee && champ('Donner à', vers), champ('Montant (€)', montant),
      h('p', { classe: 'petit' }, `Seul le budget prévu en ${nomMois(mois).toLowerCase()} change. Aucun argent réel n’est déplacé.`)],
    valider: () => {
      const v = lireMontant(montant.value);
      const cible = depassee ? couvrirId : vers.value;
      if (!v) return 'Saisis un montant.';
      if (cible === de.value) return 'Choisis deux catégories différentes.';
      if (v > ligneDe().reste) return `Il ne reste que ${euros(ligneDe().reste)} dans cette catégorie.`;
      choisi = { source: ligneDe(), vers: cible, montant: v };
      return null;
    },
  });
  if (!ok) return;
  const { source } = choisi;
  if (!source.cumul && !await confirmer(`Puiser dans ${source.categorie.nom} ?`, `${source.categorie.nom} est hors cumul : ${euros(choisi.montant)} de moins y seront prévus ce mois-ci.`, 'Oui, puiser')) return;
  if (await essayer(() => enregistrerMouvement({ mois, de: source.id, vers: choisi.vers, montant: choisi.montant, motif: depassee ? 'couvrir' : 'deplacer' }))) {
    dire(`${euros(choisi.montant)} : ${source.categorie.nom} → ${categorie(choisi.vers).nom}`);
    apres();
  }
}

export function carteReport(rendre) {
  const r = reportAFaire(moisDe(aujourdhui()), etat);
  if (!r) return null;
  const nom = nomMois(r.bilan.mois).toLowerCase();
  const suivant = nomMois(moisPlus(r.bilan.mois, 1)).toLowerCase();
  const faire = (vers, texte) => essayer(async () => { await enregistrerReport(r.bilan, vers); dire(texte); rendre(); });
  if (r.fait) {
    return h('section', { classe: 'carte alerte-bleu' }, h('h2', {}, `Le reste de ${nom} a changé`),
      h('p', { classe: 'petit' }, `Reporté : ${euros(r.fait.montant)}. Nouveau reste : ${euros(r.montant)}.`),
      h('button', { type: 'button', classe: 'bouton', onclick: () => faire(r.fait.vers, 'Report mis à jour') }, 'Mettre à jour le report'));
  }
  const boutons = [
    ['suivant', 'Mois suivant', `Reporté en ${suivant}`],
    ...(categorie('epargne') && !categorie('epargne').supprime ? [['epargne', 'Vers l’épargne', 'Ajouté à ton objectif d’épargne']] : []),
  ].sort((a, b) => Number(b[0] === etat.reglages.report) - Number(a[0] === etat.reglages.report));
  return h('section', { classe: 'carte alerte-bleu' }, h('h2', {}, `Il reste ${euros(r.montant)} de ${nom}`),
    h('p', { classe: 'petit' }, `Où veux-tu les mettre ? « Mois suivant » les ajoute au budget de ${suivant}. « Vers l’épargne » augmente ton objectif d’épargne de ${suivant}.`),
    h('div', { classe: 'actions' }, boutons.map(([vers, texte, message], i) => h('button', { type: 'button', classe: `bouton ${i ? 'leger' : ''}`, onclick: () => faire(vers, message) }, texte))),
    h('button', { type: 'button', classe: 'bouton leger mini', onclick: () => faire('aucun', 'Reste non reporté') }, 'Ne pas reporter'));
}

// Réglage : choix mis en avant à la fin du mois.
export const choixReport = (rendre) => h('section', { classe: 'carte' }, h('h2', {}, 'Report du reste en fin de mois'),
  choix('Report du reste', [['suivant', 'Mois suivant'], ['epargne', 'Vers l’épargne']], etat.reglages.report || 'suivant', (v) => essayer(async () => { await changerReglages({ report: v }); rendre(); })),
  h('p', { classe: 'petit' }, 'C’est le choix proposé en premier. L’application te demande toujours ton accord.'));

export function historique(mois, rendre) {
  const nom = (id) => categorie(id)?.nom || 'Catégorie';
  const liste = etat.mouvements.filter((m) => m.mois === mois).sort((a, b) => b.creeLe.localeCompare(a.creeLe));
  const recu = etat.reports.find((r) => moisPlus(r.mois, 1) === mois && r.vers !== 'aucun' && r.montant > 0);
  return h('section', { classe: 'carte' },
    h('div', { classe: 'rang' }, h('h2', {}, 'Montants déplacés'), h('button', { type: 'button', classe: 'bouton mini', onclick: () => fenetreDeplacer(mois, null, rendre) }, 'Déplacer un montant')),
    recu && h('p', { classe: 'petit' }, `Report de ${nomMois(recu.mois).toLowerCase()} : ${euros(recu.montant)} ${recu.vers === 'epargne' ? 'vers l’épargne' : 'dans le budget du mois'}.`),
    liste.length ? h('ul', { classe: 'liste' }, liste.map((m) => h('li', { classe: 'operation' },
      h('span', { classe: 'operation-texte' }, h('span', {}, `${nom(m.de)} → ${nom(m.vers)}`), h('small', {}, `${dateLongue(m.date)} · ${m.motif === 'couvrir' ? 'dépassement couvert' : 'déplacement'}`)),
      h('strong', {}, euros(m.montant)),
      h('button', { type: 'button', classe: 'bouton mini', 'aria-label': `Annuler : ${nom(m.de)} vers ${nom(m.vers)}, ${euros(m.montant)}`,
        onclick: async () => { if (await confirmer('Annuler ce déplacement ?', `${euros(m.montant)} reviendront dans ${nom(m.de)}.`, 'Oui, annuler') && await essayer(async () => { await annulerMouvement(m.id); return true; })) { dire('Déplacement annulé'); rendre(); } } }, 'Annuler'))))
      : !recu && h('p', { classe: 'petit' }, 'Aucun déplacement ce mois-ci.'));
}
