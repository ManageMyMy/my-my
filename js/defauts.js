// Valeurs de départ : catégories, modèles, monnaies et mots reconnus.

const sous = (prefixe, liste) => liste.map(([cle, nom, fixe]) => ({ id: `${prefixe}-${cle}`, nom, ...(fixe ? { fixe: true } : {}) }));

export const CATEGORIES = [
  { id: 'dime', role: 'dime', nom: 'Dîme', couleur: '#149fae', sens: 'objectif', ordre: 0, sous: sous('dim', [['eglise', 'Église locale']]) },
  {
    id: 'essentiel', nom: 'Essentiel', couleur: '#e8368f', sens: 'limite', ordre: 1,
    sous: sous('ess', [['logement', 'Logement'], ['nourriture', 'Nourriture'], ['transport', 'Transport'], ['telephone', 'Abonnement téléphonique'],
      ['netflix', 'Netflix'], ['electricite', 'Électricité'], ['impactx', 'Impact X'], ['claude', 'Claude']]),
  },
  { id: 'epargne', nom: 'Épargne', couleur: '#6ca61f', sens: 'objectif', ordre: 2, sous: sous('epa', [['urgence', "Fonds d'urgence"], ['securite', 'Sécurité'], ['projets', 'Projets futurs']]) },
  { id: 'investissement', nom: 'Investissement', couleur: '#f2602a', sens: 'objectif', ordre: 3, sous: sous('inv', [['entreprise', 'Entreprise'], ['formation', 'Formation rentable'], ['immobilier', 'Immobilier'], ['placements', 'Placements']]) },
  {
    id: 'plaisir', nom: 'Plaisir et dons', couleur: '#6b3fc0', sens: 'limite', ordre: 4,
    sous: sous('pla', [['loisirs', 'Loisirs'], ['sorties', 'Sorties'], ['vacances', 'Vacances'], ['offrandes', 'Offrandes'], ['dons', 'Dons'], ['developpement', 'Développement personnel']]),
  },
  {
    id: 'entrees', role: 'entrees', nom: 'Entrées', couleur: '#1f9d5b', sens: 'objectif', ordre: 99,
    sous: sous('ent', [['salaire', 'Salaire'], ['business', 'Business'], ['remboursement', 'Remboursement', true], ['cadeau', 'Cadeau'], ['pret', 'Prêt reçu', true]]),
  },
];

export const CATEGORIE_DETTES = { id: 'dettes', nom: 'Dettes', couleur: '#8a5a2b', sens: 'objectif', ordre: 5, sous: [] };

export const REPARTITION = {
  depuis: '0000-00', dime: 10,
  parts: { essentiel: 40, epargne: 20, investissement: 20, plaisir: 20 },
  cumul: { dime: false, essentiel: true, epargne: false, investissement: true, plaisir: true },
};

const modele = (nom, e, ep, i, p, d) => ({ nom, parts: { essentiel: e, epargne: ep, investissement: i, plaisir: p, dettes: d } });
export const MODELES = [
  modele('Actuel', 40, 20, 20, 20, 0),
  modele('Charges élevées', 55, 20, 15, 10, 0),
  modele('Investisseur', 40, 15, 30, 15, 0),
  modele("Dettes d'abord", 50, 10, 0, 20, 20),
];

export const DEVISES = {
  EUR: { signe: '€', nom: 'Euro' },
  XOF: { signe: 'FCFA', nom: 'Franc CFA', fixe: 655.957 },
  USD: { signe: '$', nom: 'Dollar US' },
  CNY: { signe: '¥', nom: 'Yuan' },
};

export const COULEURS = ['#e8368f', '#d63a3a', '#f2602a', '#c98a00', '#6ca61f', '#149fae', '#2f6fe0', '#6b3fc0', '#8a5a2b', '#5a6580'];

// Mots reconnus -> [catégorie, sous-catégorie]. Sans accents, en minuscules, au singulier.
const groupe = (cible, mots) => mots.split(' ').map((m) => [m, cible]);
export const MOTS = new Map([
  ...groupe(['essentiel', 'ess-nourriture'], 'riz pain course supermarche marche viande poulet poisson legume fruit lait oeuf eau carrefour lidl auchan leclerc aldi intermarche monoprix casino epicerie boulangerie nourriture repas cantine'),
  ...groupe(['essentiel', 'ess-logement'], 'loyer logement appartement maison'),
  ...groupe(['essentiel', 'ess-transport'], 'bus metro tram train taxi uber essence carburant gazole parking peage navigo sncf transport velo'),
  ...groupe(['essentiel', 'ess-telephone'], 'telephone forfait orange sfr bouygues sosh mobile internet'),
  ...groupe(['essentiel', 'ess-netflix'], 'netflix'),
  ...groupe(['essentiel', 'ess-electricite'], 'electricite edf engie'),
  ...groupe(['essentiel', 'ess-impactx'], 'impact'),
  ...groupe(['essentiel', 'ess-claude'], 'claude'),
  ...groupe(['essentiel', null], 'pharmacie medicament medecin docteur assurance'),
  ...groupe(['plaisir', 'pla-sorties'], 'restaurant resto cafe bar cinema cine ugc pathe gaumont sortie concert mcdo pizza kebab'),
  ...groupe(['plaisir', 'pla-loisirs'], 'jeu loisir sport chaussure vetement spotify musique'),
  ...groupe(['plaisir', 'pla-vacances'], 'vacance hotel voyage avion billet airbnb'),
  ...groupe(['plaisir', 'pla-offrandes'], 'offrande'),
  ...groupe(['plaisir', 'pla-dons'], 'don aumone'),
  ...groupe(['plaisir', 'pla-developpement'], 'livre conference'),
  ...groupe(['epargne', null], 'epargne livret'),
  ...groupe(['epargne', 'epa-urgence'], 'urgence'),
  ...groupe(['investissement', 'inv-formation'], 'formation'),
  ...groupe(['investissement', 'inv-placements'], 'bourse action etf placement'),
  ...groupe(['investissement', 'inv-immobilier'], 'immobilier'),
  ...groupe(['investissement', 'inv-entreprise'], 'entreprise'),
  ...groupe(['dime', 'dim-eglise'], 'dime eglise'),
]);

export const MOTS_ENTREES = new Map([
  ['salaire', 'ent-salaire'], ['paie', 'ent-salaire'], ['paye', 'ent-salaire'], ['business', 'ent-business'], ['vente', 'ent-business'], ['client', 'ent-business'],
  ['remboursement', 'ent-remboursement'], ['rembourse', 'ent-remboursement'], ['cadeau', 'ent-cadeau'], ['anniversaire', 'ent-cadeau'], ['pret', 'ent-pret'], ['emprunt', 'ent-pret'],
]);
