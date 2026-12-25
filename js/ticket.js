// Cherche le total, la date et le magasin dans le texte d'un ticket. Tout reste à vérifier par la personne.
import { lireMontant } from './calculs.js';
import { normaliser } from './proposition.js';

const MOIS = ['janv', 'fevr', 'mars', 'avri', 'mai', 'juin', 'juil', 'aout', 'sept', 'octo', 'nove', 'dece'];
// Confusions fréquentes de la lecture, corrigées dans les mots seulement.
const mots = (ligne) => ` ${normaliser(ligne).split(' ').map((m) => (/[a-z]/.test(m) ? m.replace(/0/g, 'o').replace(/[1|]/g, 'l') : m)).join(' ')} `;
const NON = / (sous total|ss total|s total|total ht|ht|tva|remise|rendu|monnaie|especes?|economies?|fidelite|points?|avantages?|avant|cagnotte|recu(?! c)|capital|siret|tel) /;
const RANGS = [/ (net a payer|total a payer|a payer|total ttc|montant ttc|montant total|total general|montant du) /, / ([tfi1l]?o[trf]a[li]?|total) /, / (cb|carte|bancaire|montant|visa|mastercard|paiement|regle) /];

function montants(ligne, cfa) {
  const sans = ligne.replace(/\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}|\d{1,2}[:h]\d{2}(?::\d{2})?|\d+(?:[.,]\d+)?\s*%/g, ' ');
  const motif = cfa ? /\d{1,3}(?:[ .,]\d{3})+(?!\d)|\d{3,7}/g : /(?:\d{1,3}(?:[ .]\d{3})+|\d+)\s?[.,]\s?\d{2}(?!\d)/g;
  return [...sans.matchAll(motif)].map(([m]) => (cfa ? lireMontant(m.replace(/\D/g, '')) : lireMontant(m.replace(/\s/g, '').replace(/[.,](?=\d{2}$)/, ',')))).filter(Boolean);
}

// entete : seconde lecture du haut du ticket, faite pour les logos.
export function lireTicket(texte, aujourdhui, entete = '') {
  const lignes = String(texte || '').split('\n').map((l) => l.trim()).filter(Boolean);
  const tout = lignes.join('\n');
  const cfa = /\bF?\s?CFA\b|\bXOF\b/i.test(tout);
  const devise = cfa ? 'XOF' : /€|\bEUR/i.test(tout) ? 'EUR' : null;

  // Total : la ligne la plus parlante, confirmée si le même montant revient ailleurs (paiement par carte).
  const candidats = [];
  lignes.forEach((l, i) => {
    const m = mots(l);
    if (NON.test(m)) return;
    const rang = RANGS.findIndex((r) => r.test(m));
    if (rang < 0) return;
    let trouves = montants(l, cfa);
    // Total en gros caractères : le montant est parfois lu sur la ligne suivante.
    if (!trouves.length && rang < 2 && lignes[i + 1] && !NON.test(mots(lignes[i + 1]))) trouves = montants(lignes[i + 1], cfa);
    if (trouves.length) candidats.push({ rang, montant: trouves.at(-1) });
  });
  const fois = (v) => candidats.filter((c) => c.montant === v).length;
  candidats.sort((a, b) => (fois(b.montant) > 1) - (fois(a.montant) > 1) || a.rang - b.rang || b.montant - a.montant);
  const total = candidats[0]?.montant || null;

  // sur : le même montant a été lu au moins deux fois.
  return { total, sur: !!total && fois(total) > 1, devise, date: lireDate(tout, aujourdhui), magasin: lireMagasin(lignes, entete.split('\n').map((l) => l.trim()).filter(Boolean)), articles: lireArticles(lignes, cfa) };
}

function lireDate(tout, aujourdhui) {
  const trouvees = [];
  const ajouter = (a, m, j, ou) => {
    const an = Number(a) < 100 ? 2000 + Number(a) : Number(a);
    const d = new Date(Date.UTC(an, m - 1, j));
    if (d.getUTCMonth() !== m - 1 || d.getUTCDate() !== Number(j)) return;
    const iso = d.toISOString().slice(0, 10);
    // Ni date à venir, ni vieille date de garantie ou de société.
    if (iso <= aujourdhui && an >= Number(aujourdhui.slice(0, 4)) - 2) trouvees.push([ou, iso]);
  };
  for (const x of tout.matchAll(/(?<!\d)(\d{1,2})\s?([/.-])\s?(\d{1,2})\s?\2\s?(\d{4}|\d{2})(?!\d)/g)) ajouter(x[4], x[3], x[1], x.index);
  for (const x of tout.matchAll(/(?<!\d)(20\d{2})[/-](\d{2})[/-](\d{2})(?!\d)/g)) ajouter(x[1], x[2], x[3], x.index);
  for (const x of tout.matchAll(/(?<!\d)(\d{1,2})\s+(\p{L}{3,9})\.?\s+(20\d{2})/gu)) {
    const m = MOIS.findIndex((n) => normaliser(x[2]).startsWith(n.slice(0, Math.max(3, normaliser(x[2]).length))) || normaliser(x[2]).startsWith(n));
    if (m >= 0) ajouter(x[3], m + 1, x[1], x.index);
  }
  return trouvees.sort((a, b) => a[0] - b[0])[0]?.[1] || null;
}

/* ---------- Magasin ---------- */
const ENSEIGNES = ['Carrefour Market', 'Carrefour City', 'Carrefour Express', 'Carrefour Contact', 'Carrefour', 'Auchan', 'E.Leclerc', 'Leclerc', 'Intermarché', 'Super U', 'Hyper U', 'U Express', 'Système U', 'Lidl', 'Aldi', 'Monoprix', 'Franprix',
  'Casino', 'Géant Casino', 'Spar', 'Vival', 'Cora', 'Match', 'Netto', 'Grand Frais', 'Picard', 'Biocoop', 'Naturalia', 'Costco', 'Primark', 'Zara', 'H&M', 'Kiabi', 'Decathlon', 'Intersport', 'Celio', 'Jules', 'Gémo', 'La Halle',
  'Ikea', 'Conforama', 'But', 'Leroy Merlin', 'Castorama', 'Brico Dépôt', 'Bricomarché', 'Action', 'Gifi', 'Stokomani', 'Fnac', 'Darty', 'Boulanger', 'Cultura', 'Sephora', 'Nocibé', 'Marionnaud', 'Yves Rocher',
  'McDonald’s', 'Burger King', 'KFC', 'Quick', 'Subway', 'Starbucks', 'Paul', 'Brioche Dorée', 'Marie Blachère', 'Relay', 'Total Energies', 'Shell', 'Esso', 'Avia', 'La Poste', 'UGC Ciné Cité', 'UGC', 'Pathé', 'Gaumont', 'MK2', 'CGR', 'Tati', 'Prosuma', 'Sococé', 'Cap Sud', 'Dia'];
const coller = (t) => normaliser(t).replace(/ /g, '');
const CONNUES = ENSEIGNES.map((nom) => ({ nom, cle: coller(nom), n: normaliser(nom).split(' ').length })).sort((a, b) => b.cle.length - a.cle.length);

function ecart(a, b) {
  let avant = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const ici = [i];
    for (let j = 1; j <= b.length; j += 1) ici[j] = Math.min(avant[j] + 1, ici[j - 1] + 1, avant[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    avant = ici;
  }
  return avant[b.length];
}

// Reconnaît une enseigne même avec une ou deux lettres mal lues, si son nom est assez long.
const ADRESSE = / (rue|avenue|av|bd|boulevard|place|route|cedex|quartier) /;
export function enseigne(toutes, taille = 0) {
  const lignes = toutes.filter((l) => !ADRESSE.test(mots(l)));
  for (const { nom, cle, n } of CONNUES) {
    if (cle.length < taille) continue;
    const permis = cle.length < 6 ? 0 : cle.length < 10 ? 1 : 2;
    for (const l of lignes) {
      const m = mots(l).trim().split(' ');
      for (let i = 0; i < m.length; i += 1) for (const k of [n, n + 1, 1]) {
        const vu = m.slice(i, i + k).join('');
        if (Math.abs(vu.length - cle.length) <= permis && ecart(vu, cle) <= permis
          // Un nom court (« But », « Paul ») doit occuper presque toute la ligne.
          && (cle.length > 5 || m.join('').length <= cle.length + 4)) return nom;
      }
    }
  }
  return null;
}

const belle = (t) => t.slice(0, 40).trim().toLowerCase().replace(/(^|[ '’.-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase());
const HAUT = 8;
export const magasinConnu = (texte) => !!enseigne(texte.split('\n').filter((l) => l.trim()).slice(0, HAUT));

function lireMagasin(lignes, entete) {
  const connue = enseigne([...lignes.slice(0, HAUT), ...entete]);
  if (connue) return connue;
  // Le site Internet, souvent imprimé en bas, donne aussi le nom.
  const site = /(?:www[. ]{1,2}|@)([a-z0-9-]{3,30})\s?[.,]\s?(?:fr|com|net|org|sn|ci|eu)\b/i.exec(lignes.join('\n'))?.[1];
  if (site && !/^(gmail|orange|wanadoo|yahoo|hotmail|outlook|free)$/i.test(site)) return enseigne([site.replace(/-/g, ' ')]) || belle(site.replace(/-/g, ' '));
  return enseigne(lignes.filter((l) => !montants(l).length), 8) || nomAvantAdresse(lignes) || nomAvantAdresse(entete) || premierNom(lignes) || premierNom(entete);
}

// Le nom est presque toujours juste au-dessus de l'adresse, parfois sur deux lignes, et souvent répété en bas.
function nomAvantAdresse(lignes) {
  const adresse = lignes.slice(0, 14).findIndex((l) => ADRESSE.test(mots(l)) || /\b\d{5}\b/.test(l));
  if (adresse < 1) return null;
  const avant = lignes.slice(0, adresse).map((l) => nomPossible(l));
  const repete = lignes.slice(0, adresse).findIndex((l, i) => avant[i] && normaliser(l).length > 3 && lignes.slice(adresse).some((x) => normaliser(x) === normaliser(l)));
  if (repete >= 0) return belle(avant.slice(repete, repete + 2).filter(Boolean).join(' '));
  if (!avant[adresse - 1]) return null;
  // Deux lignes au plus ; la première n'est gardée que si elle ressemble à des mots.
  const deux = avant[adresse - 2] && !/(?:^| )\p{L}{1,2}(?: \p{L}{1,2})+(?: |$)/u.test(avant[adresse - 2]) ? `${avant[adresse - 2]} ` : '';
  return belle(deux + avant[adresse - 1]);
}

/* ---------- Articles ---------- */
const PAS_ARTICLE = / (total|net a payer|a payer|sous total|tva|remise|cb|carte|especes?|rendu|siret|tel|prix|volume|quantite|qte|pompe|date|caisse|ticket|euro|eur|montant|client|articles?|reduction|avantage|fidelite) /;
function lireArticles(lignes, cfa) {
  const fin = lignes.findIndex((l) => RANGS[0].test(mots(l)) || (RANGS[1].test(mots(l)) && montants(l, cfa).length));
  const articles = [];
  let somme = 0;
  for (const l of lignes.slice(0, fin < 0 ? undefined : fin)) {
    if (PAS_ARTICLE.test(mots(l)) || /\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}|\b\d{5}\b/.test(l)) continue;
    // « 2 x Croissant   2,60 € A » : le nom est avant le dernier prix.
    const m = (cfa ? /^(.*?\p{L}.*?)\s+(\d{1,3}(?:[ .]\d{3})+|\d{3,6})(?:\s*(?:F|CFA|FCFA|XOF))*[^\p{L}\d]*$/iu : /^(.*?\p{L}.*?)\s+[^\p{L}\d\s]?(\d{1,4}\s?[.,]\s?\d{2})(?!\d)\s*(?:€|EUR)?\s*(?:[A-Z\d]{1,2})?[^\p{L}\d]*$/iu).exec(l);
    if (!m) continue;
    // Une ligne égale à la somme des précédentes, et répétée plus bas, est un sous-total, même si ses lettres sont mal lues.
    const prix = montants(m[2], cfa)[0] || 0;
    if (somme && prix === somme && lignes.slice(lignes.indexOf(l) + 1).some((x) => montants(x, cfa).includes(prix))) break;
    somme += prix;
    const nom = m[1].replace(/[^\p{L}\p{N}%.,'’&/ -]/gu, ' ').replace(/\s+\d+[.,]\d{2}(?!\d).*$/, '').replace(/^[^\p{L}\p{N}]+/u, '').replace(/^(?:\p{L}\s+)?(?:\d{6,}\s+)?(?:\d{1,2}\s*[xX*]?\s+(?=\p{L}{3}))?(?:[xX*]\s+)?/u, '').replace(/\s+/g, ' ').replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}%]+$/gu, '');
    if ((nom.match(/\p{L}/gu) || []).length < 3 || !/\p{L}{3}/u.test(nom)) continue;
    const court = nom.slice(0, 32).trim().toLowerCase();
    articles.push(court[0].toUpperCase() + court.slice(1));
  }
  return [...new Set(articles)].slice(0, 30);
}

function nomPossible(l) {
  const propre = l.replace(/[^\p{L}\p{N}&'’ .-]/gu, ' ').replace(/\s+/g, ' ').replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')
    .replace(/^(?:[\p{L}\p{N}] )+|(?: [\p{L}\p{N}])+$/gu, ''); // bords du papier pris pour des lettres
  const lettres = (propre.match(/\p{L}/gu) || []).length;
  if (lettres < 3 || lettres / propre.length < 0.6 || !/\p{L}{3}/u.test(propre)) return null;
  if (/ (rue|avenue|av|bd|boulevard|place|route|cedex|tel|telephone|siret|bienvenue|merci|ticket|facture|recu|caisse|date|www|http|client|duplicata) /.test(mots(l)) || /\d{5}/.test(l)) return null;
  return propre;
}

function premierNom(lignes) {
  for (const l of lignes.slice(0, 6)) { const nom = nomPossible(l); if (nom) return belle(nom); }
  return null;
}
