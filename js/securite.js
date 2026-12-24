// Code, Face ID et clé des données.
// - Avec un code : toutes les données sont chiffrées. Sans lui, elles sont illisibles.
// - Face ID seul : l'écran est masqué, mais les données ne sont pas chiffrées.
import { lireCoffre, ecrireCoffre, changerCle, donnerCle, cleActuelle } from './stockage.js';
import { hasard, nouvelleCle, cleDepuisSecret, cleDepuisPrf, emballer, deballer, ITERATIONS } from './chiffrement.js';

let coffre = null;
export const lireSecurite = async () => { coffre = await lireCoffre(); return coffre; };
export const securite = () => ({
  active: !!coffre, code: !!coffre?.code, face: !!coffre?.face, longueur: coffre?.code?.longueur || 4, delai: coffre?.delai ?? 60,
  faceOuvreLesDonnees: !!coffre?.face?.cle,
});
const garder = async (nouveau) => { await ecrireCoffre(nouveau); coffre = nouveau; };

/* ---------- Code ---------- */
async function verrouDeCode(code, cleDonnees) {
  const sel = hasard(16);
  return { sel, iterations: ITERATIONS, longueur: code.length, cle: await emballer(cleDonnees, await cleDepuisSecret(code, sel)) };
}
const ouvrirAvecCode = async (code) => deballer(coffre.code.cle, await cleDepuisSecret(code, coffre.code.sel, coffre.code.iterations));
export async function codeJuste(code) { try { await ouvrirAvecCode(code); return true; } catch { return false; } }

export async function activerCode(code) {
  const cleDonnees = cleActuelle() || await nouvelleCle();
  const face = coffre?.face ? { ...coffre.face, cle: null } : null;
  const nouveau = { delai: 60, ...(coffre || {}), face, code: await verrouDeCode(code, cleDonnees), essais: 0, attendre: 0 };
  await changerCle(cleDonnees, nouveau);
  coffre = nouveau;
}
export const changerCode = async (code) => garder({ ...coffre, code: await verrouDeCode(code, cleActuelle()) });

export async function desactiverCode() {
  const nouveau = coffre.face ? { ...coffre, code: null, face: { ...coffre.face, cle: null } } : null;
  await changerCle(null, nouveau);
  coffre = nouveau;
}
export const changerDelai = (delai) => garder({ ...coffre, delai });

// Après 5 erreurs, l'attente double à chaque essai (30 s, puis 1 min… jusqu'à 15 min).
export const attente = () => Math.max(0, Math.ceil(((coffre?.attendre || 0) - Date.now()) / 1000));
export async function deverrouillerCode(code) {
  if (attente() > 0) return false;
  try {
    donnerCle(await ouvrirAvecCode(code));
  } catch {
    const essais = (coffre.essais || 0) + 1;
    await garder({ ...coffre, essais, attendre: essais >= 5 ? Date.now() + Math.min(900, 30 * 2 ** (essais - 5)) * 1000 : 0 });
    return false;
  }
  if (coffre.essais) await garder({ ...coffre, essais: 0, attendre: 0 });
  return true;
}

/* ---------- Face ID ---------- */
export async function faceDisponible() {
  try { return !!window.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); } catch { return false; }
}
export const nomFace = () => {
  const u = navigator.userAgent;
  if (/iPhone|iPad/.test(u) || (/Macintosh/.test(u) && navigator.maxTouchPoints > 1)) return 'Face ID';
  if (/Android/.test(u)) return 'Empreinte ou visage';
  return /Windows/.test(u) ? 'Windows Hello' : 'Touch ID';
};

async function demanderFace(face) {
  const reponse = await navigator.credentials.get({ publicKey: {
    challenge: hasard(32), allowCredentials: [{ type: 'public-key', id: face.id }], userVerification: 'required', timeout: 60000,
    extensions: { prf: { eval: { first: face.sel } } },
  } });
  // Bit 2 : l'appareil confirme avoir vérifié la personne.
  if (!reponse || !(new Uint8Array(reponse.response.authenticatorData)[32] & 4)) throw new Error('Identité non vérifiée.');
  const prf = reponse.getClientExtensionResults().prf?.results?.first;
  return prf ? new Uint8Array(prf) : null;
}

export async function activerFace() {
  const sel = hasard(32);
  const cree = await navigator.credentials.create({ publicKey: {
    rp: { name: 'My-My' }, user: { id: hasard(16), name: 'My-My', displayName: 'My-My' }, challenge: hasard(32),
    pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
    authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'preferred' }, timeout: 60000,
    extensions: { prf: { eval: { first: sel } } },
  } });
  const face = { id: new Uint8Array(cree.rawId), sel, cle: null };
  const resultat = cree.getClientExtensionResults().prf;
  if (cleActuelle()) {
    let prf = resultat?.results?.first ? new Uint8Array(resultat.results.first) : null;
    if (!prf && resultat?.enabled) { try { prf = await demanderFace(face); } catch { /* le code restera demandé à l'ouverture */ } }
    if (prf) face.cle = await emballer(cleActuelle(), await cleDepuisPrf(prf));
  }
  await garder({ delai: 60, ...(coffre || {}), face });
  return !!face.cle;
}
export const desactiverFace = () => garder(coffre.code ? { ...coffre, face: null } : null);

// Face ID peut-il ouvrir maintenant ? Oui sans chiffrement, avec sa propre clé, ou si l'application est restée ouverte.
export const facePossible = () => !!coffre?.face && (!coffre.code || !!coffre.face.cle || !!cleActuelle());
export async function deverrouillerFace() {
  const prf = await demanderFace(coffre.face);
  if (coffre.code && !cleActuelle()) {
    if (!prf) throw new Error('Entre ton code.');
    donnerCle(await deballer(coffre.face.cle, await cleDepuisPrf(prf)));
  }
  return true;
}
