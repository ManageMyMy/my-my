// Fichier de sauvegarde, toujours chiffré par un mot de passe.
import { toutLire, toutesPhotos, remplacerTout } from './stockage.js';
import { hasard, cleDepuisSecret, chiffrer, dechiffrer, chiffrerOctets, dechiffrerOctets, versBase64, depuisBase64, ITERATIONS } from './chiffrement.js';

const FORMAT = 'my-my-sauvegarde';
const FORMATS = [FORMAT, 'mon-budget-sauvegarde']; // l'ancien nom reste lisible
const TYPES = new Set(['reglages', 'memoire', 'categorie', 'operation', 'repartition', 'mouvement', 'report', 'fixe', 'objectif', 'dette', 'voyage']);

export async function creerSauvegarde(motDePasse, date) {
  const sel = hasard(16);
  const cle = await cleDepuisSecret(motDePasse, sel);
  const { iv, donnees } = await chiffrer(cle, { date, fiches: await toutLire() }, FORMAT);
  const debut = JSON.stringify({ format: FORMAT, version: 1, iterations: ITERATIONS, sel: versBase64(sel), iv: versBase64(iv), donnees: versBase64(donnees) });
  // Chaque photo est chiffrée à part : le fichier est assemblé par morceaux, sans texte géant en mémoire.
  const morceaux = [debut.slice(0, -1), ',"photos":['];
  let premiere = true;
  for (const { id, octets } of await toutesPhotos()) {
    const p = await chiffrerOctets(cle, octets, id);
    morceaux.push(premiere ? '' : ',', JSON.stringify({ id, iv: versBase64(p.iv), donnees: versBase64(p.donnees) }));
    premiere = false;
  }
  morceaux.push(']}');
  return new File(morceaux, `my-my-${date}.json`, { type: 'application/json' });
}

// Lit et vérifie un fichier sans rien modifier.
export async function lireSauvegarde(fichier, motDePasse) {
  let p;
  try { p = JSON.parse(await fichier.text()); } catch { throw new Error('Ce fichier n’est pas une sauvegarde de My-My.'); }
  if (!FORMATS.includes(p?.format)) throw new Error('Ce fichier n’est pas une sauvegarde de My-My.');
  if (p.version !== 1) throw new Error('Cette sauvegarde vient d’une version plus récente. Mets d’abord l’application à jour.');
  if (!Number.isInteger(p.iterations) || p.iterations < 100000 || p.iterations > 5000000) throw new Error('Le fichier est abîmé.');
  let contenu;
  const photos = []; // absentes des anciennes sauvegardes
  try {
    const cle = await cleDepuisSecret(motDePasse, depuisBase64(p.sel), p.iterations);
    contenu = await dechiffrer(cle, { iv: depuisBase64(p.iv), donnees: depuisBase64(p.donnees) }, p.format);
    for (const x of p.photos || []) photos.push({ id: x.id, octets: await dechiffrerOctets(cle, { iv: depuisBase64(x.iv), donnees: depuisBase64(x.donnees) }, x.id) });
  } catch { throw new Error('Mot de passe incorrect, ou fichier abîmé.'); }
  const presentes = new Set(photos.map((x) => x.id));
  if (!photos.every((x) => /^photo-/.test(x.id))) throw new Error('Le fichier est abîmé.');
  const fiches = Array.isArray(contenu.fiches) ? contenu.fiches.map((f) => (f?.photo && !presentes.has(f.photo.id) ? { ...f, photo: null } : f)) : null;
  const valide = Array.isArray(fiches) && fiches.every((f) => typeof f?.id === 'string' && TYPES.has(f.type))
    && ['reglages', 'repartition', 'categorie'].every((t) => fiches.some((f) => f.type === t));
  if (!valide) throw new Error('Le contenu de cette sauvegarde est incomplet.');
  return { date: contenu.date, fiches, photos, operations: fiches.filter((f) => f.type === 'operation').length };
}

export const restaurer = ({ fiches, date, photos }) => remplacerTout(fiches.map((f) => (f.type === 'reglages' ? { ...f, derniereSauvegarde: date } : f)), photos);

// Renvoie false si la personne a fermé la fenêtre de partage.
export async function donnerFichier(fichier) {
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [fichier] })) {
    try { await navigator.share({ files: [fichier] }); return true; } catch (e) { if (e.name === 'AbortError') return false; }
  }
  const url = URL.createObjectURL(fichier);
  const a = document.createElement('a');
  a.href = url; a.download = fichier.name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return true;
}
