// Écran de verrouillage. À l'ouverture, les données restent chiffrées tant qu'il n'est pas passé.
// Après une pause, il recouvre l'écran sans perdre une saisie en cours.
import { h } from './ui.js';
import { securite, deverrouillerCode, deverrouillerFace, facePossible, attente, nomFace } from './securite.js';
import { toutEffacer } from './stockage.js';

let ouvert = null;
export const estVerrouille = () => !!ouvert;

export function verrouiller() {
  if (ouvert) return ouvert;
  ouvert = new Promise((fini) => {
    const s = securite();
    let code = '';
    let occupe = false;
    let termine = false;
    const consigne = h('p', { role: 'status', 'aria-live': 'polite' });
    const ronds = h('div', { classe: 'verrou-ronds', role: 'img' });
    const texteNormal = s.code && facePossible() ? `Entre ton code ou utilise ${nomFace()}` : s.code ? 'Entre ton code' : `Utilise ${nomFace()}`;

    const dessiner = () => {
      ronds.setAttribute('aria-label', `${code.length} chiffre${code.length > 1 ? 's' : ''} sur ${s.longueur}`);
      ronds.replaceChildren(...Array.from({ length: s.longueur }, (_, i) => h('span', { classe: i < code.length ? 'plein' : '' })));
    };
    const ouvrir = () => {
      termine = true;
      clearInterval(horloge);
      document.body.classList.remove('verrouille');
      dlg.close(); dlg.remove();
      ouvert = null;
      fini();
    };
    const taper = async (c) => {
      if (occupe || attente() > 0 || !s.code) return;
      code = c === 'effacer' ? code.slice(0, -1) : (code + c).slice(0, s.longueur);
      dessiner();
      if (code.length < s.longueur) return;
      occupe = true;
      consigne.textContent = 'Vérification…';
      try {
        if (await deverrouillerCode(code)) { ouvrir(); return; }
        consigne.textContent = 'Code incorrect. Réessaie.';
      } catch (e) { console.error(e); consigne.textContent = 'Une erreur est survenue. Réessaie.'; } finally { occupe = false; }
      code = '';
      dessiner();
    };
    const face = async () => {
      if (occupe) return;
      occupe = true;
      try { if (await deverrouillerFace()) ouvrir(); } catch (e) { console.warn(e); consigne.textContent = s.code ? `${nomFace()} n’a pas fonctionné. Entre ton code.` : `${nomFace()} n’a pas fonctionné. Réessaie.`; } finally { occupe = false; }
    };

    const mot = h('input', { 'aria-label': 'Écris EFFACER pour confirmer', autocomplete: 'off', autocapitalize: 'characters', placeholder: 'EFFACER' });
    const souci = h('p', { role: 'alert' });
    const secours = h('details', { classe: 'verrou-secours' }, h('summary', {}, s.code ? 'Code oublié ?' : `${nomFace()} ne marche plus ?`),
      h('p', {}, s.code ? 'Personne ne peut retrouver ton code ni lire tes données sans lui. Tu peux tout effacer, puis restaurer une sauvegarde.' : 'Tu peux tout effacer sur cet appareil, puis restaurer une sauvegarde.'),
      h('p', {}, 'Pour tout effacer définitivement, écris EFFACER :'), mot, souci,
      h('button', { type: 'button', classe: 'bouton danger', onclick: async () => {
        if (mot.value.trim().toUpperCase() !== 'EFFACER') { souci.textContent = 'Écris le mot EFFACER en entier.'; return; }
        try { await toutEffacer(); location.hash = ''; location.reload(); } catch (e) { souci.textContent = e.message; }
      } }, 'Tout effacer'));

    const touche = (c) => h('button', { type: 'button', onclick: () => taper(c) }, c);
    const dlg = h('dialog', { id: 'verrou', 'aria-labelledby': 'verrou-titre',
      oncancel: (e) => e.preventDefault(),
      onclose: () => { if (!termine && !dlg.open) dlg.showModal(); },
      onkeydown: (e) => { if (e.target === mot) return; if (/^\d$/.test(e.key)) taper(e.key); else if (e.key === 'Backspace') taper('effacer'); } },
    h('div', { classe: 'verrou-boite' },
      h('h1', { id: 'verrou-titre' }, 'Application verrouillée'), consigne,
      s.code && ronds,
      s.code && h('div', { classe: 'pave' }, ['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(touche), h('span'), touche('0'),
        h('button', { type: 'button', classe: 'pave-effacer', onclick: () => taper('effacer') }, 'Effacer')),
      facePossible() && h('button', { type: 'button', classe: 'bouton verrou-face', onclick: face }, `Déverrouiller avec ${nomFace()}`),
      secours));

    const patienter = () => { const a = attente(); if (a > 0) consigne.textContent = `Trop d’essais. Attends ${a > 60 ? `${Math.ceil(a / 60)} min` : `${a} s`}.`; else if (consigne.textContent.startsWith('Trop')) consigne.textContent = texteNormal; };
    const horloge = setInterval(patienter, 1000);
    consigne.textContent = texteNormal;
    patienter();
    dessiner();
    document.body.classList.add('verrouille');
    document.body.append(dlg);
    dlg.showModal();
  });
  return ouvert;
}

// Verrouille après une absence plus longue que le délai choisi.
export function surveiller(apres) {
  let parti = 0;
  const retour = () => {
    document.body.classList.remove('cache');
    if (parti && securite().active && !ouvert && Date.now() - parti >= securite().delai * 1000) verrouiller().then(apres);
    parti = 0;
  };
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) { retour(); return; }
    if (!securite().active) return;
    parti = Date.now();
    document.body.classList.add('cache'); // rien de lisible dans l'aperçu des applications
    if (securite().delai === 0) verrouiller().then(apres);
  });
  window.addEventListener('pageshow', (e) => { if (e.persisted) retour(); });
}
