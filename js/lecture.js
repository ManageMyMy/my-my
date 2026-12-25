// Lecture d'un ticket sur l'appareil, avec Tesseract (dossier lecture/). Le moteur n'est chargé qu'à la première lecture.
// Il est lancé depuis la page : il hérite ainsi de l'interdiction de contacter un autre site.
import { versBase64 } from './chiffrement.js';

const DOSSIER = 'lecture/';
const COTE = 2200;

export const lecturePossible = () => typeof WebAssembly === 'object' && typeof Worker === 'function'
  // Petit programme « SIMD » : refusé par les appareils trop anciens pour ce moteur.
  && WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]));

async function prendre(nom) {
  let r;
  try { r = await fetch(DOSSIER + nom); } catch { r = null; }
  if (!r?.ok) throw new Error('La première lecture a besoin d’Internet pour charger l’outil (environ 5 Mo). Réessaie avec une connexion.');
  return r.arrayBuffer();
}

async function demarrer() {
  const [{ default: Tesseract }, moteur, travail, langue] = await Promise.all([
    import('../lecture/tesseract.esm.min.js'), ...['tesseract-core-simd-lstm.wasm.js', 'worker.min.js', 'fra.traineddata.gz'].map(prendre)]);
  // Le moteur reçoit la langue directement ; toute autre demande de fichier lui est refusée.
  const entree = `const langue = Uint8Array.from(atob('${versBase64(new Uint8Array(langue))}'), (c) => c.charCodeAt(0));
    self.fetch = async (u) => { if (String(u).endsWith('/fra.traineddata.gz')) return new Response(langue); throw new Error('Accès refusé'); };\n`;
  const url = URL.createObjectURL(new Blob([entree, moteur, '\n;\n', travail], { type: 'text/javascript' }));
  try {
    const w = await Tesseract.createWorker('fra', 1, { langPath: 'langue', workerPath: url, workerBlobURL: false, cacheMethod: 'none', errorHandler: (e) => console.warn(e) });
    return w;
  } finally { URL.revokeObjectURL(url); }
}

// Trouve le papier sur la table : la plus grande zone claire de la même teinte. Renvoie ses bords, ou null s'il occupe tout ou si on doute.
function trouverPapier(img) {
  const e = 160 / Math.max(img.naturalWidth, img.naturalHeight);
  const l = Math.max(1, Math.round(img.naturalWidth * e));
  const ht = Math.max(1, Math.round(img.naturalHeight * e));
  const toile = document.createElement('canvas');
  toile.width = l; toile.height = ht;
  const c = toile.getContext('2d', { willReadFrequently: true });
  c.imageSmoothingQuality = 'high';
  c.drawImage(img, 0, 0, l, ht);
  const p = c.getImageData(0, 0, l, ht).data;
  const n = l * ht;
  const clair = (i) => p[i * 4] + p[i * 4 + 1] + p[i * 4 + 2];
  // Teinte du papier : celle des points les plus clairs, ce qui s'adapte à un éclairage jaune.
  const clairs = Array.from({ length: n }, (_, i) => i).sort((a, b) => clair(b) - clair(a)).slice(0, Math.round(n * 0.1));
  const milieu = (k) => clairs.map((i) => p[i * 4 + k] / Math.max(1, p[i * 4 + 1])).sort((a, b) => a - b)[clairs.length >> 1];
  const [rouge, bleu] = [milieu(0), milieu(2)];
  const seuil = clair(clairs[clairs.length >> 1]) * 0.42; // une ombre sur le papier reste acceptée
  const papier = Array.from({ length: n }, (_, i) => clair(i) > seuil && Math.abs(p[i * 4] / Math.max(1, p[i * 4 + 1]) - rouge) < 0.09 && Math.abs(p[i * 4 + 2] / Math.max(1, p[i * 4 + 1]) - bleu) < 0.13);
  let zone = [];
  const vus = new Uint8Array(n);
  for (let d = 0; d < n; d += 1) {
    if (!papier[d] || vus[d]) continue;
    const pile = [d];
    vus[d] = 1;
    for (let k = 0; k < pile.length; k += 1) {
      const i = pile[k];
      for (const v of [i % l ? i - 1 : -1, (i + 1) % l ? i + 1 : -1, i - l, i + l]) if (v >= 0 && v < n && papier[v] && !vus[v]) { vus[v] = 1; pile.push(v); }
    }
    if (pile.length > zone.length) zone = pile;
  }
  if (zone.length < n * 0.12) return null;
  const bords = Array.from({ length: ht }, () => [l, -1]);
  for (const i of zone) { const b = bords[Math.floor(i / l)]; b[0] = Math.min(b[0], i % l); b[1] = Math.max(b[1], i % l); }
  const y1 = bords.findIndex((b) => b[1] >= 0);
  const y2 = ht - 1 - [...bords].reverse().findIndex((b) => b[1] >= 0);
  // Bords lissés : une tache ou un reflet ne doit pas couper le texte.
  const lisse = (y, k) => { const v = bords.slice(Math.max(y1, y - 6), Math.min(y2, y + 6) + 1).filter((b) => b[1] >= 0).map((b) => b[k]).sort((a, b) => a - b); return v[v.length >> 1]; };
  const lignes = [];
  for (let y = y1; y <= y2; y += 1) lignes.push([y, lisse(y, 0), lisse(y, 1) + 1]);
  const x1 = Math.min(...lignes.map((b) => b[1]));
  const x2 = Math.max(...lignes.map((b) => b[2]));
  if ((x2 - x1) < l * 0.2 || (y2 - y1) < ht * 0.25) return null;
  const z = (v) => v / e;
  return { x: z(x1), y: z(y1), l: Math.min(img.naturalWidth - z(x1), z(x2 - x1)), h: Math.min(img.naturalHeight - z(y1), z(y2 - y1 + 1)), contour: [...lignes.map((b) => [z(b[1]), z(b[0])]), ...[...lignes].reverse().map((b) => [z(b[2]), z(b[0] + 1)])] };
}

// Met le ticket à la bonne taille, en gris, et efface les ombres en comparant chaque point à son voisinage.
async function preparer(fichier, haut, decouper = true) {
  const url = URL.createObjectURL(fichier);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    // Pour un logo : le haut seulement, en plus petit et sans effacer les ombres, qui creuserait les grosses lettres.
    const papier = decouper ? trouverPapier(img) : null;
    const z = papier || { x: 0, y: 0, l: img.naturalWidth, h: img.naturalHeight };
    const e = haut ? Math.min(1, 900 / z.l) : Math.min(2, COTE / Math.max(z.l, z.h));
    const toile = document.createElement('canvas');
    const l = toile.width = Math.round(z.l * e);
    const entier = Math.round(z.h * e);
    const ht = toile.height = haut ? Math.round(entier * 0.35) : entier;
    const c = toile.getContext('2d', { willReadFrequently: true });
    c.fillStyle = '#fff';
    c.fillRect(0, 0, l, ht);
    c.drawImage(img, z.x, z.y, z.l, z.h, 0, 0, l, entier);
    const effacerTable = () => {
      if (!papier) return;
      c.beginPath();
      c.rect(0, 0, l, ht);
      papier.contour.forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo']((x - z.x) * e, (y - z.y) * e));
      c.closePath();
      c.fillStyle = '#fff';
      c.fill('evenodd');
    };
    if (haut) { effacerTable(); return toile; }
    const image = c.getImageData(0, 0, l, ht);
    const p = image.data;
    const gris = new Uint8ClampedArray(l * ht);
    const somme = new Float64Array((l + 1) * (ht + 1));
    for (let y = 0; y < ht; y += 1) {
      let ligne = 0;
      for (let x = 0; x < l; x += 1) {
        const i = y * l + x;
        gris[i] = 0.3 * p[i * 4] + 0.59 * p[i * 4 + 1] + 0.11 * p[i * 4 + 2];
        ligne += gris[i];
        somme[(y + 1) * (l + 1) + x + 1] = somme[y * (l + 1) + x + 1] + ligne;
      }
    }
    const rayon = Math.round(Math.max(l, ht) / 40);
    for (let y = 0; y < ht; y += 1) {
      const y1 = Math.max(0, y - rayon); const y2 = Math.min(ht, y + rayon + 1);
      for (let x = 0; x < l; x += 1) {
        const x1 = Math.max(0, x - rayon); const x2 = Math.min(l, x + rayon + 1);
        const moyenne = (somme[y2 * (l + 1) + x2] - somme[y1 * (l + 1) + x2] - somme[y2 * (l + 1) + x1] + somme[y1 * (l + 1) + x1]) / ((x2 - x1) * (y2 - y1));
        const i = y * l + x;
        const v = 255 * Math.min(1, Math.max(0, (gris[i] / Math.max(1, moyenne) - 0.45) / 0.5));
        p[i * 4] = p[i * 4 + 1] = p[i * 4 + 2] = v;
      }
    }
    c.putImageData(image, 0, 0);
    effacerTable();
    return toile;
  } finally { URL.revokeObjectURL(url); }
}

// Lit ligne par ligne, puis en colonnes si « assez » n'y trouve pas son compte.
// Le moteur est arrêté après chaque lecture : il occupe beaucoup de mémoire pour un téléphone.
// « connu » dit si le magasin est déjà reconnu ; sinon le haut du ticket est relu. Renvoie { texte, entete }.
export async function lireImage(fichier, assez, connu = () => true) {
  let toile = await preparer(fichier);
  let w;
  let minuteur;
  try {
    const trop = new Promise((_, ko) => { minuteur = setTimeout(() => ko(new Error('La lecture prend trop de temps. Saisis le montant toi-même.')), 60000); });
    w = await Promise.race([demarrer(), trop]);
    let texte = null;
    for (const mode of ['6', '4']) {
      // Second essai sur la photo entière, au cas où le papier aurait été mal découpé.
      if (mode === '4') { toile.width = 0; toile = await preparer(fichier, false, false); }
      await w.setParameters({ tessedit_pageseg_mode: mode, preserve_interword_spaces: '1' });
      const { data } = await Promise.race([w.recognize(toile), trop]);
      if (assez(data.text)) { texte = data.text; break; }
      texte ??= data.text;
    }
    if (connu(texte)) return { texte, entete: '' };
    const logo = await preparer(fichier, true);
    await w.setParameters({ tessedit_pageseg_mode: '11' });
    const { data } = await Promise.race([w.recognize(logo), trop]);
    logo.width = 0;
    return { texte, entete: data.text };
  } finally { clearTimeout(minuteur); toile.width = 0; w?.terminate(); }
}
