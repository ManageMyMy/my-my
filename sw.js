// Garde une copie de l'application pour qu'elle s'ouvre sans connexion.
// À chaque mise en ligne, changer VERSION : les appareils reçoivent alors la mise à jour.
const VERSION = 'budget-7';
// L'outil de lecture des tickets (5 Mo) n'est gardé qu'après sa première utilisation. Changer ce nom si ses fichiers changent.
const LECTURE = 'lecture-1';
const FICHIERS = [
  './', 'index.html', 'manifest.webmanifest', 'icone.svg', 'icones/180.png', 'icones/192.png', 'icones/512.png', 'css/style.css',
  'js/app.js', 'js/calculs.js', 'js/calendrier.js', 'js/chiffrement.js', 'js/conseils.js', 'js/defauts.js', 'js/etat.js', 'js/excel.js', 'js/lecture.js', 'js/photo.js', 'js/proposition.js', 'js/sauvegarde.js',
  'js/securite.js', 'js/stockage.js', 'js/ticket.js', 'js/ui.js', 'js/verrou.js',
  'js/ecrans/accueil.js', 'js/ecrans/agenda.js', 'js/ecrans/alertes.js', 'js/ecrans/bilan.js', 'js/ecrans/categories.js', 'js/ecrans/deplacer.js', 'js/ecrans/fixes.js', 'js/ecrans/objectifs.js',
  'js/ecrans/operations.js', 'js/ecrans/reglages.js', 'js/ecrans/saisie.js', 'js/ecrans/securite.js', 'js/ecrans/voyages.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FICHIERS.map((f) => new Request(f, { cache: 'reload' })))));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((noms) => Promise.all(noms.filter((n) => /^(budget|lecture)-/.test(n) && n !== VERSION && n !== LECTURE).map((n) => caches.delete(n)))).then(() => self.clients.claim()));
});

self.addEventListener('message', (e) => { if (e.data === 'installer') self.skipWaiting(); });

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.includes('/lecture/')) {
    e.respondWith(caches.open(LECTURE).then(async (c) => {
      const garde = await c.match(e.request);
      if (garde) return garde;
      const r = await fetch(e.request);
      if (r.ok) await c.put(e.request, r.clone()).catch(() => {}); // téléphone plein : on lit quand même
      return r;
    }));
    return;
  }
  e.respondWith(caches.open(VERSION).then(async (c) => {
    const garde = await c.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true });
    return garde || fetch(e.request);
  }));
});
