// Photos de reçus : réduites sur l'appareil. Le nouveau fichier ne contient plus ni lieu ni date de prise de vue.
import { lirePhoto } from './stockage.js';
import { h, fenetre } from './ui.js';

const COTE = 1600; // assez pour lire un ticket
const LIMITE = 300000; // octets visés

const versJpeg = (toile, qualite) => new Promise((ok) => toile.toBlob(ok, 'image/jpeg', qualite));

export async function reduirePhoto(fichier) {
  const url = URL.createObjectURL(fichier);
  try {
    const img = new Image();
    img.src = url;
    try { await img.decode(); } catch { throw new Error('Cette image n’est pas lisible. Essaie une autre photo.'); }
    const toile = document.createElement('canvas');
    let blob;
    for (const [cote, qualite] of [[COTE, 0.7], [COTE, 0.5], [1200, 0.5]]) {
      const e = Math.min(1, cote / Math.max(img.naturalWidth, img.naturalHeight));
      toile.width = Math.max(1, Math.round(img.naturalWidth * e));
      toile.height = Math.max(1, Math.round(img.naturalHeight * e));
      const c = toile.getContext('2d');
      c.fillStyle = '#fff';
      c.fillRect(0, 0, toile.width, toile.height);
      c.drawImage(img, 0, 0, toile.width, toile.height);
      blob = await versJpeg(toile, qualite);
      if (!blob) throw new Error('La photo n’a pas pu être réduite. Réessaie.');
      if (blob.size <= LIMITE) break;
    }
    toile.width = 0; // rend la mémoire tout de suite
    return new Uint8Array(await blob.arrayBuffer());
  } finally { URL.revokeObjectURL(url); }
}

export function image(octets, texte) {
  const url = URL.createObjectURL(new Blob([octets], { type: 'image/jpeg' }));
  const img = h('img', { alt: texte });
  img.onload = img.onerror = () => URL.revokeObjectURL(url);
  img.src = url;
  return img;
}

export const poids = (octets) => (octets < 1e6 ? `${Math.max(1, Math.round(octets / 1000))} Ko` : `${(octets / 1e6).toFixed(1).replace('.', ',')} Mo`);

export function voirPhoto(octets) {
  const cadre = h('button', { type: 'button', classe: 'photo-grande', 'aria-label': 'Agrandir ou réduire la photo', onclick: () => cadre.classList.toggle('zoom') }, image(octets, 'Photo du reçu'));
  return fenetre({ titre: 'Reçu', bouton: 'Fermer', sansAnnuler: true, contenu: [cadre, h('p', { classe: 'petit' }, 'Touche la photo pour l’agrandir.')] });
}
export { lirePhoto };
