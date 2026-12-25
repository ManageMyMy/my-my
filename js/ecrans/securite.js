import { etat, aujourdhui, charger, changerReglages, operationsAvecPhoto, supprimerPhotos } from '../etat.js';
import { securite, activerCode, changerCode, desactiverCode, codeJuste, activerFace, desactiverFace, changerDelai, faceDisponible, nomFace } from '../securite.js';
import { verrouiller } from '../verrou.js';
import { creerSauvegarde, lireSauvegarde, restaurer, donnerFichier } from '../sauvegarde.js';
import { jourPlus } from '../calculs.js';
import { poids } from '../photo.js';
import { h, champ, choix, confirmer, interrupteur, fenetre, dire, essayer, dateLongue } from '../ui.js';

const champCode = () => h('input', { type: 'password', inputmode: 'numeric', autocomplete: 'off', maxlength: 6 });
const champSecret = (auto) => h('input', { type: 'password', autocomplete: auto, maxlength: 200 });

function fenetreNouveauCode(changer) {
  let longueur = securite().code ? securite().longueur : 6;
  const ancien = champCode();
  const un = champCode();
  const deux = champCode();
  const aide = h('p', { classe: 'petit' });
  const zone = h('div');
  const dessiner = () => {
    zone.replaceChildren(choix('Longueur du code', [[6, '6 chiffres'], [4, '4 chiffres']], longueur, (l) => { longueur = l; dessiner(); }));
    aide.textContent = longueur === 6 ? 'Plus solide : 1 million de combinaisons.' : 'Plus rapide, mais 10 000 combinaisons seulement : un ordinateur les essaie vite.';
  };
  dessiner();
  return fenetre({
    titre: changer ? 'Changer le code' : 'Choisir un code', bouton: changer ? 'Changer' : 'Activer',
    contenu: [changer && champ('Code actuel', ancien), zone, aide, champ('Nouveau code', un), champ('Encore une fois', deux),
      h('p', { classe: 'avertissement' }, 'Note-le en lieu sûr : sans lui, personne ne peut lire tes données, pas même moi.')],
    valider: async () => {
      if (!new RegExp(`^\\d{${longueur}}$`).test(un.value)) return `Le code doit contenir ${longueur} chiffres.`;
      if (un.value !== deux.value) return 'Les deux codes sont différents.';
      if (/^(\d)\1+$/.test(un.value) || '0123456789 9876543210'.includes(un.value)) return 'Ce code est trop facile à deviner.';
      if (changer && !await codeJuste(ancien.value)) return 'Le code actuel est incorrect.';
      await (changer ? changerCode(un.value) : activerCode(un.value));
      return null;
    },
  });
}

function fenetreRetirerCode() {
  const code = champCode();
  return fenetre({
    titre: 'Retirer le code ?', bouton: 'Retirer', danger: true,
    contenu: [h('p', {}, 'Tes données ne seront plus chiffrées sur cet appareil.'), champ('Code actuel', code)],
    valider: async () => { if (!await codeJuste(code.value)) return 'Code incorrect.'; await desactiverCode(); return null; },
  });
}

async function sauvegarder(rendre) {
  const un = champSecret('new-password');
  const deux = champSecret('new-password');
  const date = aujourdhui();
  let fichier;
  if (!await fenetre({
    titre: 'Sauvegarde chiffrée', bouton: 'Préparer',
    contenu: [h('p', {}, 'Choisis un mot de passe pour ce fichier. Trois ou quatre mots faciles à retenir protègent bien mieux qu’un code à chiffres.'),
      champ('Code ou mot de passe', un), champ('Encore une fois', deux), h('p', { classe: 'avertissement' }, 'Note-le : sans lui, la sauvegarde est illisible.')],
    valider: async () => {
      if (un.value.length < 4) return 'Utilise au moins 4 caractères.';
      if (un.value !== deux.value) return 'Les deux saisies sont différentes.';
      fichier = await creerSauvegarde(un.value, date);
      return null;
    },
  })) return;
  // Deuxième bouton nécessaire : l'iPhone n'ouvre le partage que juste après un toucher.
  let donne = false;
  await fenetre({
    titre: 'Sauvegarde prête', bouton: 'Enregistrer le fichier',
    contenu: [h('p', {}, `${fichier.name} (${poids(fichier.size)}). Range ce fichier ailleurs que sur ce téléphone : iCloud Drive, Google Drive ou ton ordinateur.`)],
    valider: async () => { donne = await donnerFichier(fichier); return donne ? null : 'Le fichier n’a pas été enregistré.'; },
  });
  if (donne) { await essayer(() => changerReglages({ derniereSauvegarde: date })); dire('Sauvegarde créée'); rendre(); }
}

async function restaurerFichier(fichier, rendre) {
  const mot = champSecret('off');
  let lue;
  if (!await fenetre({
    titre: 'Ouvrir la sauvegarde', bouton: 'Ouvrir', contenu: [h('p', {}, fichier.name), champ('Code ou mot de passe du fichier', mot)],
    valider: async () => { lue = await lireSauvegarde(fichier, mot.value); return null; },
  })) return;
  const nb = lue.operations;
  const ici = etat.operations.length;
  if (!await fenetre({
    titre: 'Remplacer les données ?', bouton: 'Remplacer', danger: ici > 0,
    contenu: [h('p', {}, `Sauvegarde du ${dateLongue(lue.date)} : ${nb} opération${nb > 1 ? 's' : ''}${lue.photos.length ? ` et ${lue.photos.length} photo${lue.photos.length > 1 ? 's' : ''} de reçu` : ''}.`),
      h('p', {}, ici ? `Elle remplacera définitivement tout ce qui est sur cet appareil (${ici} opération${ici > 1 ? 's' : ''}).` : 'Aucune opération ne sera perdue sur cet appareil.')],
    valider: async () => { await restaurer(lue); await charger(); return null; },
  })) return;
  dire('Sauvegarde restaurée');
  rendre();
}

function cartePhotos(rendre) {
  const toutes = operationsAvecPhoto();
  const limite = jourPlus(aujourdhui(), -365);
  const anciennes = operationsAvecPhoto(limite).length;
  const pluriel = (n) => `${n} photo${n > 1 ? 's' : ''}`;
  return h('section', { classe: 'carte' }, h('h2', {}, 'Photos des reçus'),
    h('p', {}, toutes.length ? `${pluriel(toutes.length)} · ${poids(toutes.reduce((t, o) => t + o.photo.taille, 0))}` : 'Aucune photo pour le moment.'),
    h('p', { classe: 'petit' }, 'Elles sont réduites, gardées sur cet appareil et incluses dans tes sauvegardes.'),
    anciennes > 0 && h('button', { type: 'button', classe: 'bouton leger texte-danger', onclick: async () => {
      if (await confirmer(`Supprimer ${pluriel(anciennes)} ?`, 'Seules les photos de plus d’un an sont supprimées, définitivement. Tes opérations restent.', 'Supprimer', true)
        && await essayer(() => supprimerPhotos(limite))) { dire('Photos supprimées'); rendre(); }
    } }, `Supprimer celles de plus d’un an (${anciennes})`));
}

export default function ecranSecurite({ rendre }) {
  const s = securite();
  const nom = nomFace();
  const fichier = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: () => { const f = fichier.files[0]; fichier.value = ''; if (f) restaurerFichier(f, rendre); } });
  const infoFace = h('p', { classe: 'petit' });
  const boutonFace = interrupteur(nom, s.face, async (v) => {
    try {
      if (v) { const complet = await activerFace(); dire(s.code && !complet ? `${nom} activé ; ton code reste demandé à l’ouverture` : `${nom} activé`); } else { await desactiverFace(); dire(`${nom} désactivé`); }
    } catch (e) { console.warn(e); dire(`${nom} n’a pas été activé`); }
    rendre();
  });
  if (!s.face) { boutonFace.disabled = true; faceDisponible().then((ok) => { boutonFace.disabled = !ok; if (!ok) infoFace.textContent = `${nom} n’est pas disponible sur cet appareil ou dans ce navigateur.`; }); }
  if (s.face) infoFace.textContent = !s.code ? `Attention : ${nom} seul masque l’écran, sans chiffrer tes données. Ajoute un code pour les chiffrer.`
    : s.faceOuvreLesDonnees ? `${nom} peut ouvrir l’application et déchiffrer tes données.` : `Ton appareil ne permet pas à ${nom} de déchiffrer : le code est demandé à chaque ouverture, puis ${nom} suffit après une pause.`;

  const derniere = etat.reglages.derniereSauvegarde;
  return [
    h('header', { classe: 'entete' }, h('h1', {}, 'Sécurité'), h('a', { classe: 'bouton leger', href: '#/reglages' }, 'Réglages')),
    h('div', { classe: 'reglages' },
      h('div', { classe: 'pile' },
        h('section', { classe: 'carte' }, h('h2', {}, 'Verrouillage (à ton choix)'),
          h('div', { classe: 'rang' }, h('span', {}, nom), boutonFace), infoFace,
          h('div', { classe: 'rang' }, h('span', {}, 'Code personnel'), interrupteur('Code personnel', s.code, async (v) => { if (await (v ? fenetreNouveauCode(false) : fenetreRetirerCode())) dire(v ? 'Code activé, données chiffrées' : 'Code retiré'); rendre(); })),
          s.code && h('button', { type: 'button', classe: 'bouton leger', onclick: async () => { if (await fenetreNouveauCode(true)) { dire('Code changé'); rendre(); } } }, 'Changer le code'),
          s.active && h('p', { classe: 'legende' }, 'Verrouiller après'),
          s.active && choix('Verrouiller après', [[0, 'Aussitôt'], [60, '1 min'], [300, '5 min']], s.delai, (d) => essayer(async () => { await changerDelai(d); rendre(); })),
          s.active && h('button', { type: 'button', classe: 'bouton large', onclick: () => verrouiller().then(rendre) }, 'Verrouiller maintenant')),
        h('section', { classe: 'carte' }, h('h2', {}, 'Ce que cela protège'),
          h('ul', { classe: 'conseils petit' },
            h('li', {}, 'Avec un code, tes données sont chiffrées sur l’appareil. Sans le code, elles sont illisibles.'),
            h('li', {}, `${nom} dans une application web est moins puissant que dans l’application de ta banque : seul, il masque l’écran sans chiffrer.`),
            h('li', {}, 'Un code court ne résiste pas longtemps à un spécialiste qui aurait copié le contenu de ton appareil.'),
            h('li', {}, 'Supprimer l’application de l’écran d’accueil peut effacer tes données : garde une sauvegarde récente.')))),
      h('div', { classe: 'pile' },
        h('section', { classe: 'carte' }, h('h2', {}, 'Sauvegarde chiffrée'),
          h('p', { classe: 'petit' }, derniere ? `Dernière sauvegarde : ${dateLongue(derniere)}` : 'Aucune sauvegarde pour le moment.'),
          h('div', { classe: 'actions' }, h('button', { type: 'button', classe: 'bouton', onclick: () => essayer(() => sauvegarder(rendre)) }, 'Sauvegarder'),
            h('button', { type: 'button', classe: 'bouton leger', onclick: () => fichier.click() }, 'Restaurer')), fichier,
          h('div', { classe: 'rang' }, h('span', {}, 'Rappel chaque semaine'), interrupteur('Rappel chaque semaine', etat.reglages.rappel !== false, (v) => essayer(async () => { await changerReglages({ rappel: v }); rendre(); }))),
          h('p', { classe: 'avertissement' }, 'Note ton mot de passe : sans lui, la sauvegarde est illisible.')),
        cartePhotos(rendre),
        h('section', { classe: 'carte' }, h('h2', {}, 'Changer d’appareil'),
          h('p', { classe: 'petit' }, 'Sauvegarde ici, envoie-toi le fichier, puis touche « Restaurer » sur l’autre appareil (iPhone, Android ou PC). La restauration remplace les données, elle ne les mélange pas. Le verrouillage est à régler sur chaque appareil.')))),
  ];
}
