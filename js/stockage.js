// Seul fichier qui touche à IndexedDB. Rien ne sort de l'appareil.
// Une fiche est rangée { id, contenu } ou, si un code est activé, { id, iv, donnees } (chiffrée).
import { chiffrer, dechiffrer } from './chiffrement.js';

const NOM = 'budget';
const COFFRE = '_coffre'; // réglages du verrouillage, lisibles avant l'ouverture
let base = null;
let cle = null; // clé des données, en mémoire seulement
let file = Promise.resolve();

// Une seule écriture à la fois : aucune ne peut se glisser dans un changement de clé.
const enFile = (action) => { const p = file.then(action, action); file = p.catch(() => {}); return p; };

const canal = 'BroadcastChannel' in self ? new BroadcastChannel('budget') : null;
export const ecouterAutresOnglets = (action) => { if (canal) canal.onmessage = (e) => action(e.data); };
const prevenir = (quoi) => canal?.postMessage(quoi);

const coder = async (fiche, k) => (k ? { id: fiche.id, ...(await chiffrer(k, fiche, fiche.id)) } : { id: fiche.id, contenu: fiche });
const decoder = async (ligne, k) => {
  if (ligne.contenu) return ligne.contenu;
  if (!k) throw new Error('Données verrouillées.');
  return dechiffrer(k, ligne, ligne.id);
};

function ouvrir() {
  if (base) return base;
  base = new Promise((ok, ko) => {
    const d = indexedDB.open(NOM, 1);
    d.onupgradeneeded = () => d.result.createObjectStore('fiches', { keyPath: 'id' });
    d.onsuccess = () => {
      d.result.onversionchange = () => { d.result.close(); base = null; };
      ok(d.result);
    };
    d.onerror = () => { base = null; ko(d.error); };
  });
  return base;
}

async function lire(demande) {
  const db = await ouvrir();
  return new Promise((ok, ko) => {
    const r = demande(db.transaction('fiches').objectStore('fiches'));
    r.onsuccess = () => ok(r.result);
    r.onerror = () => ko(r.error);
  });
}

// Tout est écrit ensemble, ou rien ne l'est.
async function modifier(action) {
  const db = await ouvrir();
  await new Promise((ok, ko) => {
    const t = db.transaction('fiches', 'readwrite');
    action(t.objectStore('fiches'));
    t.oncomplete = ok;
    t.onerror = t.onabort = () => ko(t.error || new Error('Écriture impossible.'));
  });
}

const lignes = async () => (await lire((s) => s.getAll())).filter((l) => l.id !== COFFRE);

export async function toutLire() {
  return Promise.all((await lignes()).map((l) => decoder(l, cle)));
}

export const ecrire = (fiches, aSupprimer = []) => enFile(async () => {
  const codees = await Promise.all(fiches.map((f) => coder(f, cle)));
  await modifier((s) => { codees.forEach((l) => s.put(l)); aSupprimer.forEach((id) => s.delete(id)); });
  prevenir('donnees');
});

// Restauration : remplace toutes les fiches, sans toucher au verrouillage.
export const remplacerTout = (fiches) => enFile(async () => {
  const anciennes = await lignes();
  const codees = await Promise.all(fiches.map((f) => coder(f, cle)));
  await modifier((s) => { anciennes.forEach((l) => s.delete(l.id)); codees.forEach((l) => s.put(l)); });
  prevenir('donnees');
});

/* ---------- Verrouillage ---------- */
export const lireCoffre = async () => (await lire((s) => s.get(COFFRE)))?.coffre || null;
export const ecrireCoffre = (coffre) => enFile(() => modifier((s) => (coffre ? s.put({ id: COFFRE, coffre }) : s.delete(COFFRE))));
export const donnerCle = (k) => { cle = k; };
export const cleActuelle = () => cle;

// Chiffre (ou déchiffre, si nouvelle = null) toutes les fiches et enregistre le coffre d'un seul coup.
export const changerCle = (nouvelle, coffre) => enFile(async () => {
  const fiches = await Promise.all((await lignes()).map((l) => decoder(l, cle)));
  const codees = await Promise.all(fiches.map((f) => coder(f, nouvelle)));
  await modifier((s) => { codees.forEach((l) => s.put(l)); if (coffre) s.put({ id: COFFRE, coffre }); else s.delete(COFFRE); });
  cle = nouvelle;
  prevenir('securite');
});

export async function toutEffacer() {
  const db = await ouvrir();
  db.close();
  base = null;
  await new Promise((ok, ko) => {
    const d = indexedDB.deleteDatabase(NOM);
    d.onsuccess = ok;
    d.onerror = () => ko(d.error);
    d.onblocked = () => ko(new Error('Ferme les autres onglets de l’application, puis recommence.'));
  });
  prevenir('securite');
}

export async function demanderPersistance() {
  try { return navigator.storage?.persist ? await navigator.storage.persist() : false; } catch { return false; }
}
