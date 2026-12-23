// Garde l'application (pas les données) dans le cache : ouverture immédiate, même hors ligne.
// Les fichiers sont renouvelés tous ensemble en arrière-plan ; la nouvelle version sert à la visite suivante.
const KHO = 'preciosa-app-1';
const VO = ['./', 'styles.css', 'i18n.js', 'quoc-gia.js', 'media.js', 'media-worker.js', 'app.js'];
const goc = self.registration.scope;
const url = (f) => new URL(f, goc).href;

async function lamMoi() {
  const kho = await caches.open(KHO);
  // Chaque fichier est lu en entier tout de suite : sinon les 6 connexions du navigateur restent occupées et tout se bloque.
  const ds = await Promise.all(VO.map(async (f) => {
    const r = await fetch(url(f), { cache: 'no-cache' });
    if (!r.ok || r.redirected) throw new Error('incomplet');
    return { chu: await r.text(), kieu: r.headers.get('Content-Type') };
  }));
  let moi = false;
  for (let i = 0; i < VO.length; i++) {
    const cu = await kho.match(url(VO[i]));
    if (cu && (await cu.text()) !== ds[i].chu) moi = true;
  }
  await Promise.all(VO.map((f, i) => kho.put(url(f), new Response(ds[i].chu, { headers: { 'Content-Type': ds[i].kieu } }))));
  return moi;
}
self.addEventListener('install', (e) => e.waitUntil(lamMoi().then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('preciosa-app-') && k !== KHO) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('message', (e) => {
  if (e.data === 'lam-moi') e.waitUntil(lamMoi().then((moi) => { if (moi) e.source?.postMessage('ban-moi'); }).catch(() => {}));
});
self.addEventListener('fetch', (e) => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url), khoa = u.origin + u.pathname;
  if (!VO.some((f) => url(f) === khoa)) return;
  e.respondWith(caches.open(KHO).then((k) => k.match(khoa)).then((c) => c || fetch(r)));
});
