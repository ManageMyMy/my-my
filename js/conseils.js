// Versets (Louis Segond 1910, domaine public) et conseils du bilan mensuel.

export const VERSETS = [
  { ref: 'Malachie 3:10', pour: ['dime'], texte: 'Apportez à la maison du trésor toutes les dîmes, afin qu’il y ait de la nourriture dans ma maison.' },
  { ref: 'Proverbes 3:9-10', pour: ['dime', 'entrees'], texte: 'Honore l’Éternel avec tes biens, et avec les prémices de tout ton revenu : alors tes greniers seront remplis d’abondance, et tes cuves regorgeront de moût.' },
  { ref: '1 Timothée 5:8', pour: ['essentiel'], texte: 'Si quelqu’un n’a pas soin des siens, et principalement de ceux de sa famille, il a renié la foi, et il est pire qu’un infidèle.' },
  { ref: 'Matthieu 6:33', pour: ['essentiel'], texte: 'Cherchez premièrement le royaume et la justice de Dieu ; et toutes ces choses vous seront données par-dessus.' },
  { ref: 'Proverbes 6:6-8', pour: ['epargne'], texte: 'Va vers la fourmi, paresseux ; considère ses voies, et deviens sage. Elle n’a ni chef, ni inspecteur, ni maître ; elle prépare en été sa nourriture, elle amasse pendant la moisson de quoi manger.' },
  { ref: 'Proverbes 21:20', pour: ['epargne', 'cumul'], texte: 'De précieux trésors et de l’huile sont dans la demeure du sage ; mais l’insensé les engloutit.' },
  { ref: 'Matthieu 25:21', pour: ['investissement'], texte: 'C’est bien, bon et fidèle serviteur ; tu as été fidèle en peu de chose, je te confierai beaucoup ; entre dans la joie de ton maître.' },
  { ref: 'Ecclésiaste 11:2', pour: ['investissement'], texte: 'Donnes-en une part à sept et même à huit, car tu ne sais pas quel malheur peut arriver sur la terre.' },
  { ref: 'Ecclésiaste 3:12-13', pour: ['plaisir'], texte: 'J’ai reconnu qu’il n’y a de bonheur pour eux qu’à se réjouir et à se donner du bien-être pendant leur vie ; mais que, si un homme mange et boit et jouit du bien-être au milieu de tout son travail, c’est là un don de Dieu.' },
  { ref: '2 Corinthiens 9:7', pour: ['plaisir'], texte: 'Que chacun donne comme il l’a résolu en son cœur, sans tristesse ni contrainte ; car Dieu aime celui qui donne avec joie.' },
];

// Verset lié à la catégorie concernée ; il change d'un jour à l'autre.
export function versetPour(themes, date) {
  const jour = Math.floor(Date.parse(date) / 864e5);
  for (const t of themes) {
    const choix = VERSETS.filter((v) => v.pour.includes(t));
    if (choix.length) return choix[jour % choix.length];
  }
  return VERSETS[jour % VERSETS.length];
}

const deNom = (nom) => (/^[aeiouyéèêîôh]/i.test(nom) ? `d’${nom}` : `de ${nom}`);

// fini = le mois est terminé. argent() met en forme les montants.
export function conseilsDuMois(bilan, precedent, fini, argent) {
  if (!bilan.actif) return ['Ajoute un revenu pour ce mois : les conseils apparaîtront ici.'];
  const c = [];
  const apresDime = bilan.revenu - (bilan.lignes.find((l) => l.dime)?.prevu || 0);

  if (bilan.disponible < 0) c.push(`Le cumul est dépassé de ${argent(-bilan.disponible)}. ${fini ? 'Prévois un mois suivant plus léger.' : 'Reporte les achats qui peuvent attendre.'}`);
  for (const l of bilan.lignes.filter((x) => x.categorie.sens === 'limite' && x.reste < 0)) {
    const besoin = apresDime > 0 ? Math.ceil(l.depense / apresDime * 100) : 0;
    c.push(`${l.categorie.nom} dépasse de ${argent(-l.reste)}.${l.cumul && bilan.disponible >= 0 ? ' Le cumul le couvre.' : ''}${besoin > l.part && besoin <= 100 ? ` Sa part est de ${l.part} % ; il aurait fallu ${besoin} %.` : ''}`);
  }
  const dime = bilan.lignes.find((l) => l.dime);
  if (dime?.prevu > 0) c.push(dime.reste > 0 ? `Dîme : il reste ${argent(dime.reste)} à verser.` : 'Dîme versée en entier.');
  for (const l of bilan.lignes.filter((x) => !x.dime && x.categorie.sens === 'objectif' && x.prevu > 0)) {
    if (l.reste <= 0) c.push(`Objectif ${deNom(l.categorie.nom.toLowerCase())} atteint, continue ainsi.`);
    else if (fini) c.push(`${l.categorie.nom} : il manquait ${argent(l.reste)}. Un versement dès la paie t’aiderait.`);
  }
  // Plus forte hausse par rapport au mois d'avant (au moins 20 % et 10 €).
  const hausses = bilan.lignes.filter((l) => l.categorie.sens === 'limite').map((l) => ({ l, avant: precedent.lignes.find((p) => p.id === l.id)?.depense || 0 }))
    .filter(({ l, avant }) => avant > 0 && l.depense - avant >= Math.max(1000, avant * 0.2)).sort((a, b) => (b.l.depense - b.avant) - (a.l.depense - a.avant));
  if (hausses.length) c.push(`${hausses[0].l.categorie.nom} a augmenté de ${argent(hausses[0].l.depense - hausses[0].avant)} par rapport au mois précédent.`);
  if (bilan.nbAClasser) c.push(`${bilan.nbAClasser} opération${bilan.nbAClasser > 1 ? 's' : ''} à classer pour un bilan plus juste.`);
  if (bilan.disponible > 0) c.push(fini ? `Le mois se termine avec ${argent(bilan.disponible)} dans le cumul.` : `Il reste ${argent(bilan.disponible)} dans le cumul.`);
  return c;
}
