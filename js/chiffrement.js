// Chiffrement standard du navigateur (WebCrypto) : AES-GCM 256 bits et PBKDF2-SHA-256.
export const ITERATIONS = 600000;
const texte = new TextEncoder();
const lecture = new TextDecoder();

export const hasard = (n) => crypto.getRandomValues(new Uint8Array(n));
export const nouvelleCle = () => crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);

// Transforme un code ou un mot de passe en clé. Volontairement lent, pour freiner les essais.
export async function cleDepuisSecret(secret, sel, iterations = ITERATIONS) {
  const base = await crypto.subtle.importKey('raw', texte.encode(secret.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: sel, iterations }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

// Clé dérivée du secret fourni par Face ID (extension PRF des clés d'accès).
export async function cleDepuisPrf(octets) {
  const base = await crypto.subtle.importKey('raw', octets, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: texte.encode('budget-face') }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

// « lien » empêche d'échanger deux fiches chiffrées entre elles.
export async function chiffrerOctets(cle, octets, lien) {
  const iv = hasard(12);
  return { iv, donnees: new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: texte.encode(lien) }, cle, octets)) };
}
export async function dechiffrerOctets(cle, { iv, donnees }, lien) {
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: texte.encode(lien) }, cle, donnees));
}

export const chiffrer = (cle, objet, lien) => chiffrerOctets(cle, texte.encode(JSON.stringify(objet)), lien);
export const dechiffrer = async (cle, paquet, lien) => JSON.parse(lecture.decode(await dechiffrerOctets(cle, paquet, lien)));

// La clé des données est elle-même rangée chiffrée par le code ou par Face ID.
export const emballer = async (cleDonnees, par) => chiffrerOctets(par, new Uint8Array(await crypto.subtle.exportKey('raw', cleDonnees)), 'cle');
export const deballer = async (paquet, par) => crypto.subtle.importKey('raw', await dechiffrerOctets(par, paquet, 'cle'), { name: 'AES-GCM' }, true, ['encrypt', 'decrypt']);

export function versBase64(octets) {
  let s = '';
  for (let i = 0; i < octets.length; i += 0x8000) s += String.fromCharCode(...octets.subarray(i, i + 0x8000));
  return btoa(s);
}
export const depuisBase64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
