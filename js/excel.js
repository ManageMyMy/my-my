// Fabrique un vrai classeur .xlsx sur l'appareil, sans bibliothèque. Un .xlsx est un dossier compressé de fichiers XML.
import { bilanMois, bilanPeriode, operationsPeriode } from './calculs.js';
import { DEVISES } from './defauts.js';

/* ---------- Dossier .zip (sans compression) ---------- */
const TABLE = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
export function crc32(octets) {
  let c = 0xffffffff;
  for (const o of octets) c = TABLE[(c ^ o) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function zip(fichiers) {
  const texte = new TextEncoder();
  const morceaux = [];
  const index = [];
  let position = 0;
  const bloc = (champs) => {
    const b = new DataView(new ArrayBuffer(champs.reduce((t, [n]) => t + n, 0)));
    let i = 0;
    for (const [n, v] of champs) { if (n === 2) b.setUint16(i, v, true); else b.setUint32(i, v, true); i += n; }
    return new Uint8Array(b.buffer);
  };
  for (const [nom, contenu] of fichiers) {
    const n = texte.encode(nom);
    const d = texte.encode(contenu);
    // 0x0800 : noms en UTF-8 ; 0x0021 : 1er janvier 1980.
    const commun = [[2, 20], [2, 0x0800], [2, 0], [2, 0], [2, 0x0021], [4, crc32(d)], [4, d.length], [4, d.length], [2, n.length], [2, 0]];
    const entete = bloc([[4, 0x04034b50], ...commun]);
    index.push(bloc([[4, 0x02014b50], [2, 20], ...commun, [2, 0], [2, 0], [2, 0], [4, 0], [4, position]]), n);
    morceaux.push(entete, n, d);
    position += entete.length + n.length + d.length;
  }
  const taille = index.reduce((t, x) => t + x.length, 0);
  const fin = bloc([[4, 0x06054b50], [2, 0], [2, 0], [2, fichiers.length], [2, fichiers.length], [4, taille], [4, position], [2, 0]]);
  return [...morceaux, ...index, fin];
}

/* ---------- Classeur ---------- */
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const LIENS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PAQUET = 'http://schemas.openxmlformats.org/package/2006';
const STYLES = { titre: 1, entete: 2, argent: 3, date: 4, total: 5, gras: 6, taux: 7 };

// Les caractères invisibles interdits en XML sont retirés.
const proteger = (t) => String(t).replace(/[^\t\n\r\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export function colonne(n) { let t = ''; for (let i = n + 1; i > 0; i = Math.floor((i - 1) / 26)) t = String.fromCharCode(65 + (i - 1) % 26) + t; return t; }
export const numeroJour = (iso) => { const [a, m, j] = iso.split('-').map(Number); return Date.UTC(a, m - 1, j) / 864e5 + 25569; };

// Une case : [valeur, style] ou valeur seule. Un texte reste toujours du texte, jamais une formule.
function feuille({ lignes, largeurs, entete }) {
  const xml = lignes.map((ligne, r) => `<row r="${r + 1}">${ligne.map((x, c) => {
    const [v, style] = Array.isArray(x) ? x : [x];
    if (v === null || v === undefined || v === '') return '';
    const debut = `<c r="${colonne(c)}${r + 1}"${style ? ` s="${STYLES[style]}"` : ''}`;
    return typeof v === 'number' ? `${debut}><v>${v}</v></c>` : `${debut} t="inlineStr"><is><t xml:space="preserve">${proteger(v)}</t></is></c>`;
  }).join('')}</row>`).join('');
  const fige = entete ? `<pane ySplit="${entete}" topLeftCell="A${entete + 1}" activePane="bottomLeft" state="frozen"/>` : '';
  const filtre = entete && lignes.length > entete ? `<autoFilter ref="A${entete}:${colonne(largeurs.length - 1)}${lignes.length}"/>` : '';
  return `${XML}<worksheet xmlns="${NS}"><sheetViews><sheetView workbookViewId="0">${fige}</sheetView></sheetViews><cols>${largeurs.map((l, i) => `<col min="${i + 1}" max="${i + 1}" width="${l}" customWidth="1"/>`).join('')}</cols><sheetData>${xml}</sheetData>${filtre}</worksheet>`;
}

const styles = () => `${XML}<styleSheet xmlns="${NS}"><numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.00"/></numFmts>`
  + '<fonts count="4"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="14"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>'
  + '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF1C2B5E"/><bgColor indexed="64"/></patternFill></fill></fills>'
  + '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="8">'
  + [[0, 0, 0], [0, 1, 0], [0, 2, 2], [164, 0, 0], [14, 0, 0], [164, 3, 0], [0, 3, 0], [0, 0, 0]].map(([n, f, r]) => `<xf numFmtId="${n}" fontId="${f}" fillId="${r}" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1"/>`).join('')
  + '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';

export function classeur(feuilles) {
  const type = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
  const n = feuilles.length;
  return zip([
    ['[Content_Types].xml', `${XML}<Types xmlns="${PAQUET}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${type}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${type}.styles+xml"/>${feuilles.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${type}.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', `${XML}<Relationships xmlns="${PAQUET}/relationships"><Relationship Id="rId1" Type="${LIENS}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${XML}<workbook xmlns="${NS}" xmlns:r="${LIENS}"><sheets>${feuilles.map((f, i) => `<sheet name="${proteger(f.nom)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${XML}<Relationships xmlns="${PAQUET}/relationships">${feuilles.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${LIENS}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${n + 1}" Type="${LIENS}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', styles()],
    ...feuilles.map((f, i) => [`xl/worksheets/sheet${i + 1}.xml`, feuille(f)]),
  ]);
}

/* ---------- Contenu de l'export ---------- */
const euro = (centimes, style = 'argent') => [centimes / 100, style];
const entetes = (noms) => noms.map((n) => [n, 'entete']);
const TYPES = { revenu: 'Revenu', remboursement: 'Remboursement', pret: 'Prêt reçu' };

// type : jour, semaine, mois, annee ou tout ; titre : période en clair.
export function feuillesExport(type, date, titre, donnees) {
  const { categories, voyages = [] } = donnees;
  const ops = operationsPeriode(type, date, donnees.operations).sort((a, b) => a.date.localeCompare(b.date) || a.creeLe.localeCompare(b.creeLe));
  const b = bilanPeriode(type, date, donnees);
  const cat = (id) => categories.find((c) => c.id === id);
  const prevus = type === 'mois' ? bilanMois(date.slice(0, 7), donnees) : null;

  const resume = [[[`My-My · ${titre}`, 'titre']], [], [['Revenus', 'gras'], null, euro(b.revenu, 'total')], [['Dépenses', 'gras'], null, euro(b.depenses, 'total')],
    [['Avec dîme, épargne et investissement', 'gras'], null, euro(b.utilises, 'total')], [], entetes(['Catégorie', 'Sous-catégorie', 'Montant (€)', ...(prevus ? ['Prévu (€)', 'Reste (€)'] : [])])];
  const lignes = prevus ? prevus.lignes.map((l) => b.lignes.find((x) => x.id === l.id) || { id: l.id, categorie: l.categorie, montant: 0, sous: [] }) : b.lignes;
  for (const l of [...lignes, ...b.lignes.filter((x) => !lignes.includes(x))]) {
    const p = prevus?.lignes.find((x) => x.id === l.id);
    resume.push([[l.categorie?.nom || 'À classer', 'gras'], null, euro(l.montant, 'total'), ...(p && prevus.actif ? [euro(p.prevu, 'total'), euro(p.reste, 'total')] : [])]);
    for (const s of l.sous) resume.push([null, s.nom, euro(s.montant)]);
  }

  const detail = [entetes(['Date', 'Type', 'Libellé', 'Catégorie', 'Sous-catégorie', 'Dépense (€)', 'Entrée (€)', 'Monnaie', 'Montant d’origine', 'Taux pour 1 €', 'Mois du budget', 'Voyage'])];
  for (const o of ops) {
    const entree = o.sens === 'entree';
    const c = cat(o.categorieId);
    const s = cat(entree ? 'entrees' : o.categorieId)?.sous.find((x) => x.id === o.sousCategorieId);
    const sansCategorie = entree && o.nature !== 'remboursement';
    detail.push([[numeroJour(o.date), 'date'], entree ? TYPES[o.nature] : 'Dépense', o.libelle, sansCategorie ? 'Entrées' : c?.nom || 'À classer', s?.nom,
      entree ? null : euro(o.montant), entree ? euro(o.montant) : null, DEVISES[o.devise].signe, euro(o.montantDevise), [o.taux, 'taux'], o.mois, voyages.find((v) => v.id === o.voyageId)?.nom]);
  }

  const feuilles = [{ nom: 'Résumé', lignes: resume, largeurs: [38, 28, 16, 16, 16] }, { nom: 'Opérations', lignes: detail, largeurs: [12, 16, 32, 20, 26, 14, 14, 10, 18, 15, 16, 20], entete: 1 }];
  if (type === 'annee' || type === 'tout') {
    const mois = [...new Set(ops.map((o) => o.mois))].sort();
    const parMois = mois.map((m) => bilanPeriode('mois', `${m}-01`, donnees));
    const ids = [...new Set(parMois.flatMap((x) => x.lignes.map((l) => l.id)))].sort((x, y) => (cat(x)?.ordre ?? 99) - (cat(y)?.ordre ?? 99));
    feuilles.push({ nom: 'Par mois', entete: 1, largeurs: [12, 14, 14, ...ids.map(() => 18)], lignes: [entetes(['Mois', 'Revenus (€)', 'Dépenses (€)', ...ids.map((id) => cat(id)?.nom || 'À classer')]),
      ...parMois.map((x, i) => [mois[i], euro(x.revenu), euro(x.depenses), ...ids.map((id) => euro(x.lignes.find((l) => l.id === id)?.montant || 0))])] });
  }
  return feuilles;
}

export const fichierExcel = (nom, feuilles) => new File(classeur(feuilles), nom, { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
