import { etat, aujourdhui, categorie, categoriesActives, sousActives, existe, enregistrerOperation, supprimerOperation, tauxDe } from '../etat.js';
import { bilanMois, jourPlus, moisDe, moisPlus, versEuros, voyageDu } from '../calculs.js';
import { DEVISES } from '../defauts.js';
import { image, lirePhoto, poids, reduirePhoto, voirPhoto } from '../photo.js';
import { lecturePossible, lireImage } from '../lecture.js';
import { lireTicket, magasinConnu } from '../ticket.js';
import { lireDictee, proposerCategorie, proposerEntree, ressembleAUneEntree } from '../proposition.js';
import { h, champ, choix, euros, argent, nombre, nomMois, dateLongue, dire, essayer, confirmer, assurerTaux, lireMontant } from '../ui.js';
import { fenetreCategorie, fenetreSous } from './categories.js';

const NATURES = { 'ent-remboursement': 'remboursement', 'ent-pret': 'pret' };

export default function saisie({ params }) {
  const nouvelle = !params[0] || params[0] === 'nouveau'; // #/saisie/nouveau/2027-01-23 choisit la date
  const ancienne = !nouvelle ? etat.operations.find((o) => o.id === params[0]) : null;
  if (!nouvelle && !ancienne) return [h('h1', {}, 'Opération introuvable'), h('a', { classe: 'bouton', href: '#/operations' }, 'Voir mes opérations')];

  // Pendant un voyage, la monnaie locale est déjà choisie.
  const deviseDu = (date) => { const v = voyageDu(date, etat.voyages); return v && tauxDe(v.devise) ? v.devise : 'EUR'; };
  const vide = (date = aujourdhui()) => ({ sens: 'depense', devise: deviseDu(date), deviseChoisie: false, voyage: true, date, categorieId: null, sousDepense: null, sousEntree: 'ent-salaire', suivant: false, choisi: false, sousChoisie: false, ignorerEntree: false, photo: undefined });
  let f = vide(/^\d{4}-\d{2}-\d{2}$/.test(params[1] || '') ? params[1] : undefined);
  if (ancienne) {
    const entree = ancienne.sens === 'entree';
    f = { ...f, sens: ancienne.sens, devise: ancienne.devise, date: ancienne.date, categorieId: ancienne.categorieId,
      sousDepense: entree ? null : ancienne.sousCategorieId, sousEntree: entree ? ancienne.sousCategorieId : 'ent-salaire',
      suivant: ancienne.mois !== moisDe(ancienne.date), deviseChoisie: true, voyage: !!ancienne.voyageId, choisi: true, sousChoisie: true, ignorerEntree: true };
  }

  const montant = h('input', { classe: 'montant', inputmode: 'decimal', autocomplete: 'off', enterkeyhint: 'done', placeholder: '0', 'aria-label': 'Montant',
    value: ancienne ? nombre(ancienne.montantDevise).replace(/[\s\u202f\u00a0]/g, '') : '', oninput: () => { erreur.textContent = ''; dessinerEquivalent(); if (zoneDictee.firstChild) dessiner(); } });
  const devise = h('select', { 'aria-label': 'Monnaie', onchange: async () => {
    if (await assurerTaux(devise.value)) { f.devise = devise.value; f.deviseChoisie = true; } else devise.value = f.devise;
    dessinerEquivalent();
  } }, Object.entries(DEVISES).map(([id, d]) => h('option', { value: id }, d.signe)));
  devise.value = f.devise;
  const equivalent = h('p', { classe: 'petit', 'aria-live': 'polite' });
  const erreur = h('p', { classe: 'erreur', role: 'alert' });
  const libelle = h('input', { autocomplete: 'off', maxlength: 80, placeholder: 'Exemple : riz', value: ancienne?.libelle || '', enterkeyhint: 'done', oninput: () => { proposer(); dessiner(); } });
  const date = h('input', { type: 'date', value: f.date, 'aria-label': 'Date', onchange: () => changerDate(date.value || aujourdhui()) });
  const zoneVoyage = h('div');
  const zoneDictee = h('div', { 'aria-live': 'polite' });
  const zoneSens = h('div');
  const zoneDate = h('div');
  const zoneConseil = h('div', { 'aria-live': 'polite' });
  const zoneType = h('section', { classe: 'carte' });

  const zonePhoto = h('div', { classe: 'pile', 'aria-live': 'polite' });
  let dernierLu = null; // libellé venu du ticket, remplaçable par une nouvelle lecture
  let original = null; // la photo entière, plus facile à lire que la version réduite
  const appareil = h('button', { type: 'button', classe: 'bouton leger carre', 'aria-label': 'Photo du reçu', title: 'Photo du reçu', onclick: () => fichier.click() }, '📷');
  const fichier = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async () => {
    const choisi = fichier.files[0];
    fichier.value = '';
    if (!choisi || bouton.disabled) return;
    bouton.disabled = appareil.disabled = true; // rien n'est enregistré avant la fin de la réduction
    zonePhoto.replaceChildren(h('p', { classe: 'petit' }, 'Préparation de la photo…'));
    try { f.photo = await reduirePhoto(choisi); original = choisi; } catch (e) { console.warn(e); dire(e.message); }
    bouton.disabled = appareil.disabled = false;
    dessinerPhoto();
  } });

  function dessinerPhoto() {
    const rangee = f.photo === undefined ? ancienne?.photo : null;
    if (!f.photo && !rangee) { zonePhoto.replaceChildren(); return; }
    const vignette = h('button', { type: 'button', classe: 'vignette', 'aria-label': 'Voir la photo du reçu', disabled: true });
    const zoneLecture = h('div', { classe: 'pile' });
    const montrer = (octets) => {
      if (!octets) { vignette.textContent = '?'; return; }
      vignette.append(image(octets, ''));
      vignette.disabled = false;
      vignette.onclick = () => voirPhoto(octets);
      if (lecturePossible()) proposerLecture(zoneLecture, () => original || new Blob([octets], { type: 'image/jpeg' }));
    };
    if (rangee) essayer(() => lirePhoto(rangee.id)).then(montrer); else montrer(f.photo);
    zonePhoto.replaceChildren(h('div', { classe: 'rang serre' }, vignette, h('span', { classe: 'petit operation-texte' }, `Reçu joint · ${poids(rangee ? rangee.taille : f.photo.length)}`),
      h('button', { type: 'button', classe: 'bouton mini', onclick: () => { f.photo = ancienne?.photo ? null : undefined; original = null; dessinerPhoto(); appareil.focus(); } }, 'Retirer')), zoneLecture);
  }

  // Le ticket lu est une proposition : la personne compare avec la photo, puis enregistre.
  function proposerLecture(zone, source) {
    const lire = h('button', { type: 'button', classe: 'bouton leger large', onclick: async () => {
      zone.replaceChildren(h('p', { classe: 'petit', role: 'status' }, 'Lecture du ticket… La première fois, l’outil se charge (environ 5 Mo).'));
      try {
        const lu = await lireImage(source(), (texte) => lireTicket(texte, aujourdhui()).total, magasinConnu);
        const t = lireTicket(lu.texte, aujourdhui(), lu.entete);
        // Un ou deux articles vont dans le libellé ; au-delà, la personne choisit.
        const retenus = new Set(t.articles.length <= 2 ? t.articles : []);
        const titre = () => [t.magasin, [...retenus].join(', ')].filter(Boolean).join(' · ').slice(0, 80);
        const apercu = h('p', { classe: 'petit' });
        const montrerTitre = () => { apercu.textContent = titre() ? `Libellé : ${titre()}` : ''; };
        montrerTitre();
        const puce = (a) => { const b = h('button', { type: 'button', classe: 'puce', 'aria-pressed': String(retenus.has(a)), onclick: () => { if (!retenus.delete(a)) retenus.add(a); b.setAttribute('aria-pressed', String(retenus.has(a))); montrerTitre(); } }, a); return b; };
        if (!t.total && !t.date && !t.magasin && !t.articles.length) throw new Error('Ticket illisible. Essaie une photo plus nette et bien éclairée.');
        const signe = DEVISES[t.devise || f.devise].signe;
        zone.replaceChildren(h('div', { classe: 'carte orange' }, h('p', {}, h('strong', {}, 'Lu sur le ticket, à vérifier')),
          h('p', {}, [t.total ? `${nombre(t.total)}\u00a0${signe}` : 'Total introuvable', t.date && dateLongue(t.date), t.magasin].filter(Boolean).join(' · ')),
          t.total && !t.sur && h('p', { classe: 'petit' }, 'Montant lu une seule fois : compare-le bien avec la photo.'),
          t.articles.length > 0 && h('p', { classe: 'legende' }, 'Articles lus : touche ceux à mettre dans le libellé'),
          t.articles.length > 0 && h('div', { classe: 'puces', role: 'group', 'aria-label': 'Articles lus' }, t.articles.map(puce)), apercu,
          h('button', { type: 'button', classe: 'bouton large', onclick: () => essayer(async () => {
            if (t.devise && t.devise !== f.devise) {
              if (!await assurerTaux(t.devise)) return;
              f.devise = devise.value = t.devise;
            }
            f.deviseChoisie = true;
            if (t.total) montant.value = nombre(t.total).replace(/[\s\u202f\u00a0]/g, '');
            if (titre() && (!libelle.value.trim() || libelle.value === dernierLu)) libelle.value = dernierLu = titre();
            if (t.date) f.date = t.date;
            erreur.textContent = '';
            proposer();
            // Magasin inconnu : les articles peuvent suffire à trouver la catégorie.
            const p = f.sens === 'depense' && !f.choisi && !f.categorieId && proposerCategorie(t.articles.join(' '), etat.memoire.mots, existe);
            if (p) { f.categorieId = p.categorieId; f.sousDepense = p.sousCategorieId; }
            dessiner(); dessinerEquivalent();
            proposerLecture(zone, source);
            montant.focus();
          }) }, 'Remplir avec ces informations')));
      } catch (e) {
        console.warn(e);
        zone.replaceChildren(h('p', { classe: 'erreur' }, e.message), lire);
      }
    } }, 'Lire le ticket');
    zone.replaceChildren(lire);
  }

  // Une phrase dictée peut contenir le montant : il est proposé, jamais enregistré sans vérification.
  async function prendreDictee(d) {
    if (d.devise !== f.devise) {
      if (!await assurerTaux(d.devise)) return;
      f.devise = d.devise; f.deviseChoisie = true; devise.value = d.devise;
    }
    montant.value = nombre(d.montant).replace(/[\s\u202f\u00a0]/g, '');
    libelle.value = d.libelle;
    erreur.textContent = '';
    proposer(); dessiner(); dessinerEquivalent();
  }

  // Une opération gardée dans sa monnaie d'origine conserve son taux d'origine.
  const tauxUtilise = () => (ancienne && ancienne.devise === f.devise ? ancienne.taux : tauxDe(f.devise));

  function dessinerEquivalent() {
    const v = lireMontant(montant.value);
    equivalent.textContent = f.devise !== 'EUR' && v ? `Soit ${euros(versEuros(v, tauxUtilise()))}` : '';
  }

  function proposer() {
    if (f.sens === 'entree') { if (!f.sousChoisie) f.sousEntree = proposerEntree(libelle.value) || 'ent-salaire'; return; }
    if (f.choisi) return;
    const p = proposerCategorie(libelle.value, etat.memoire.mots, existe);
    f.categorieId = p?.categorieId || null;
    f.sousDepense = p?.sousCategorieId || null;
  }

  const voyageVise = () => etat.voyages.find((v) => v.id === ancienne?.voyageId) || voyageDu(f.date, etat.voyages);

  function changerDate(d) {
    f.date = d;
    if (!f.deviseChoisie) { f.devise = deviseDu(d); devise.value = f.devise; dessinerEquivalent(); }
    dessiner();
  }

  function changerSens(sens) { f.sens = sens; f.ignorerEntree = true; proposer(); dessiner(); }

  function selectCategorie(nom) {
    const actives = categoriesActives();
    const actuelle = categorie(f.categorieId);
    if (actuelle?.supprime) actives.push(actuelle);
    const s = h('select', { 'aria-label': nom, onchange: () => { f.categorieId = s.value || null; f.sousDepense = null; f.choisi = true; dessiner(); s.isConnected || zoneType.querySelector('select')?.focus(); } },
      h('option', { value: '' }, 'À classer'), actives.map((c) => h('option', { value: c.id }, c.nom + (c.supprime ? ' (supprimée)' : ''))));
    s.value = f.categorieId || '';
    return h('div', { classe: 'rang serre' }, s, h('button', { type: 'button', classe: 'bouton pointille carre', 'aria-label': 'Créer une catégorie', onclick: () => fenetreCategorie((id) => { f.categorieId = id; f.sousDepense = null; f.choisi = true; dessiner(); }) }, '+'));
  }

  function puces(c, actuelle, onchoix) {
    const liste = sousActives(c);
    const cachee = c.sous.find((s) => s.id === actuelle && s.supprime);
    return h('div', { classe: 'puces', role: 'group', 'aria-label': 'Sous-catégorie' },
      [...liste, ...(cachee ? [cachee] : [])].map((s) => h('button', { type: 'button', classe: 'puce', 'aria-pressed': String(s.id === actuelle), onclick: () => onchoix(s.id) }, s.nom)),
      h('button', { type: 'button', classe: 'puce pointille', onclick: () => fenetreSous(c, null, onchoix) }, '+ Ajouter'));
  }

  function dessiner() {
    // Garde le focus clavier sur le même bouton après la mise à jour.
    const actif = document.activeElement;
    const repere = [zoneSens, zoneDate, zoneType].some((z) => z.contains(actif)) && actif.tagName === 'BUTTON' ? actif.textContent : null;
    const auj = aujourdhui();
    zoneSens.replaceChildren(choix('Type d’opération', [['depense', '− Dépense'], ['entree', '+ Entrée']], f.sens, changerSens));
    date.value = f.date;
    zoneDate.replaceChildren(choix('Raccourcis de date', [[auj, 'Aujourd’hui'], [jourPlus(auj, -1), 'Hier']], f.date, changerDate),
      h('p', { classe: 'petit' }, `${dateLongue(f.date)}${f.date === auj ? ' (aujourd’hui)' : f.date > auj ? ' (date à venir)' : ''}`));

    const v = f.sens === 'depense' && voyageVise();
    zoneVoyage.replaceChildren(...(v ? [h('label', { classe: 'rang' }, h('span', {}, `Dépense du voyage « ${v.nom} »`),
      h('input', { type: 'checkbox', role: 'switch', classe: 'interrupteur', checked: f.voyage, onchange: (e) => { f.voyage = e.target.checked; } }))] : []));

    const dictee = !lireMontant(montant.value) && lireDictee(libelle.value);
    zoneDictee.replaceChildren(...(dictee ? [h('button', { type: 'button', classe: 'bouton large', onclick: () => prendreDictee(dictee) }, `Utiliser ${nombre(dictee.montant)}\u00a0${DEVISES[dictee.devise].signe}`)] : []));

    zoneConseil.replaceChildren();
    if (f.sens === 'depense' && !f.ignorerEntree && ressembleAUneEntree(libelle.value)) {
      zoneConseil.append(h('div', { classe: 'carte orange' }, h('p', {}, h('strong', {}, 'On dirait une entrée d’argent. C’est bien ça ?')),
        h('div', { classe: 'actions' },
          h('button', { type: 'button', classe: 'bouton leger', onclick: () => { f.ignorerEntree = true; dessiner(); } }, 'Non, une dépense'),
          h('button', { type: 'button', classe: 'bouton', onclick: () => changerSens('entree') }, 'Oui, une entrée'))));
    }

    if (f.sens === 'depense') {
      const c = categorie(f.categorieId);
      zoneType.replaceChildren(h('p', { classe: 'legende' }, f.choisi || !c ? 'Catégorie (facultatif)' : 'Catégorie proposée, modifiable'), selectCategorie('Catégorie'),
        ...(c ? [h('p', { classe: 'legende' }, 'Sous-catégorie (facultatif)'), puces(c, f.sousDepense, (id) => { f.sousDepense = f.sousDepense === id ? null : id; f.choisi = true; dessiner(); })] : []));
    } else {
      const nature = NATURES[f.sousEntree] || 'revenu';
      const mois = moisDe(f.date);
      zoneType.replaceChildren(h('p', { classe: 'legende' }, 'Type d’entrée'), puces(categorie('entrees'), f.sousEntree, (id) => { f.sousEntree = id; f.sousChoisie = true; dessiner(); }),
        ...(nature === 'revenu' ? [h('label', { classe: 'rang' }, h('span', {}, `Compter pour le mois suivant (${nomMois(moisPlus(mois, 1)).toLowerCase()})`),
          h('input', { type: 'checkbox', role: 'switch', classe: 'interrupteur', checked: f.suivant, onchange: (e) => { f.suivant = e.target.checked; } })),
        h('p', { classe: 'petit' }, 'La dîme est calculée automatiquement sur ce revenu.')] : []),
        ...(nature === 'remboursement' ? [h('p', { classe: 'legende' }, 'Catégorie à recréditer'), selectCategorie('Catégorie à recréditer'), h('p', { classe: 'petit' }, 'Pas de dîme : ce n’est pas un revenu.')] : []),
        ...(nature === 'pret' ? [h('p', { classe: 'petit' }, 'Noté comme une dette à rendre, suivie dans « Objectifs et dettes » : pas de dîme, et ton disponible ne change pas.')] : []));
    }
    if (repere) [zoneSens, zoneDate, zoneType].flatMap((z) => [...z.querySelectorAll('button')]).find((b) => b.textContent === repere)?.focus();
  }

  const bouton = h('button', { type: 'submit', classe: 'bouton large' }, 'Enregistrer');

  async function valider(e) {
    e.preventDefault();
    if (bouton.disabled) return;
    const v = lireMontant(montant.value);
    const dictee = !v && lireDictee(libelle.value);
    if (dictee) { await prendreDictee(dictee); if (lireMontant(montant.value)) erreur.textContent = 'Montant lu dans ton texte : vérifie-le, puis enregistre.'; return; }
    if (!v) { erreur.textContent = 'Saisis un montant, par exemple 25 ou 25,50.'; montant.focus(); return; }
    const taux = tauxUtilise();
    const centimes = versEuros(v, taux);
    if (centimes < 1) { erreur.textContent = 'Ce montant est inférieur à 1 centime d’euro.'; montant.focus(); return; }
    const entree = f.sens === 'entree';
    const nature = entree ? NATURES[f.sousEntree] || 'revenu' : null;
    const mois = moisDe(f.date);
    const op = {
      ...(ancienne || {}), sens: f.sens, nature, montant: centimes, devise: f.devise, montantDevise: v, taux, libelle: libelle.value.trim(), date: f.date,
      mois: nature === 'revenu' && f.suivant ? moisPlus(mois, 1) : mois,
      categorieId: entree && nature !== 'remboursement' ? null : f.categorieId,
      sousCategorieId: entree ? f.sousEntree : f.sousDepense,
      voyageId: (!entree && f.voyage && voyageVise()?.id) || null,
    };
    bouton.disabled = true;
    const faite = await essayer(() => enregistrerOperation(op, f.choisi, f.photo));
    bouton.disabled = false;
    if (!faite) return;

    let texte = 'Enregistré';
    const bilan = bilanMois(op.mois, etat);
    const l = bilan.lignes.find((x) => x.id === op.categorieId);
    if (l && bilan.actif) texte += ` · ${l.categorie.nom} : ${l.reste >= 0 ? `reste ${argent(l.reste)}` : `dépassé de ${argent(-l.reste)}`}`;
    else if (nature === 'revenu') texte += ` · ${argent(centimes)} répartis en ${nomMois(op.mois).toLowerCase()}`;
    dire(texte);
    if (ancienne) { location.replace(`#/operations/${op.mois}`); return; }
    f = vide();
    montant.value = ''; libelle.value = ''; devise.value = f.devise;
    original = null;
    dessinerEquivalent(); dessiner(); dessinerPhoto(); montant.focus();
  }

  async function supprimer() {
    if (!await confirmer('Supprimer cette opération ?', `${ancienne.libelle || 'Opération'} · ${euros(ancienne.montant)}. ${ancienne.nature === 'pret' || etat.dettes.some((d) => d.operationId === ancienne.id) ? 'Le suivi de ce prêt sera supprimé aussi. ' : ''}Cette action est définitive.`, 'Supprimer', true)) return;
    await essayer(async () => { await supprimerOperation(ancienne.id); dire('Opération supprimée'); location.replace(`#/operations/${ancienne.mois}`); });
  }

  if (!ancienne) proposer();
  dessiner();
  dessinerEquivalent();
  dessinerPhoto();
  // Sur PC, le curseur est déjà dans le montant.
  if (!ancienne && matchMedia('(pointer: fine)').matches) queueMicrotask(() => montant.focus());

  return [
    h('h1', {}, ancienne ? 'Modifier l’opération' : 'Nouvelle opération'),
    h('form', { classe: 'saisie', onsubmit: valider, novalidate: true },
      h('div', { classe: 'pile' }, zoneSens,
        h('section', { classe: 'carte' },
          h('p', { classe: 'legende' }, 'Montant (seul champ obligatoire)'),
          h('div', { classe: 'rang serre' }, montant, devise), equivalent, erreur,
          h('div', { classe: 'rang serre bas' }, champ('Libellé (facultatif)', libelle), appareil), fichier,
          h('p', { classe: 'petit' }, 'Au micro du clavier, tu peux dire « taxi 12 euros ».'), zoneDictee, zonePhoto, champ('Date', date), zoneDate, zoneVoyage)),
      h('div', { classe: 'pile' }, zoneConseil, zoneType, bouton,
        ancienne && h('button', { type: 'button', classe: 'bouton leger texte-danger', onclick: supprimer }, 'Supprimer'),
        h('p', { classe: 'petit grand-ecran' }, 'Astuce : la touche Entrée enregistre.'))),
  ];
}
