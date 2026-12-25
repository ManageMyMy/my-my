// Cherche le total, la date et le magasin dans le texte d'un ticket. Tout reste à vérifier par la personne.
import { lireMontant } from './calculs.js';
import { normaliser } from './proposition.js';

const MOIS = ['janv', 'fevr', 'mars', 'avri', 'mai', 'juin', 'juil', 'aout', 'sept', 'octo', 'nove', 'dece'];
// Confusions fréquentes de la lecture, corrigées dans les mots seulement.
const mots = (ligne) => ` ${normaliser(ligne).split(' ').map((m) => (/[a-z]/.test(m) ? m.replace(/0/g, 'o').replace(/[1|]/g, 'l') : m)).join(' ')} `;
const NON = / (sous total|s total|total ht|ht|tva|remise|rendu|monnaie|especes?|economies?|fidelite|points?|avantages?|avant|cagnotte|recu|capital|siret|tel) /;
const RANGS = [/ (net a payer|total a payer|a payer|total ttc|montant ttc|montant total|total general|montant du) /, / ([tfi1l]?o[trf]a[li]?|total) /, / (cb|carte|bancaire|montant|visa|mastercard|paiement|regle) /];

function montants(ligne, cfa) {
  const sans = ligne.replace(/\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}|\d{1,2}[:h]\d{2}(?::\d{2})?|\d+(?:[.,]\d+)?\s*%/g, ' ');
  const motif = cfa ? /\d{1,3}(?:[ .,]\d{3})+(?!\d)|\d{3,7}/g : /(?:\d{1,3}(?:[ .]\d{3})+|\d+)\s?[.,]\s?\d{2}(?!\d)/g;
  return [...sans.matchAll(motif)].map(([m]) => (cfa ? lireMontant(m.replace(/\D/g, '')) : lireMontant(m.replace(/\s/g, '').replace(/[.,](?=\d{2}$)/, ',')))).filter(Boolean);
}

export function lireTicket(texte, aujourdhui) {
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
  return { total, sur: !!total && fois(total) > 1, devise, date: lireDate(tout, aujourdhui), magasin: lireMagasin(lignes) };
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

function lireMagasin(lignes) {
  for (const l of lignes.slice(0, 6)) {
    const propre = l.replace(/[^\p{L}\p{N}&'’ .-]/gu, ' ').replace(/\s+/g, ' ').replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')
      .replace(/^(?:[\p{L}\p{N}] )+|(?: [\p{L}\p{N}])+$/gu, ''); // bords du papier pris pour des lettres
    const lettres = (propre.match(/\p{L}/gu) || []).length;
    if (lettres < 3 || lettres / propre.length < 0.6 || !/\p{L}{3}/u.test(propre)) continue;
    if (/ (rue|avenue|av|bd|boulevard|place|route|cedex|tel|telephone|siret|bienvenue|merci|ticket|facture|recu|caisse|date|www|http|client|duplicata) /.test(mots(l)) || /\d{5}/.test(l)) continue;
    const court = propre.slice(0, 40).trim().toLowerCase();
    return court.replace(/(^|[ '’.-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase());
  }
  return null;
}
