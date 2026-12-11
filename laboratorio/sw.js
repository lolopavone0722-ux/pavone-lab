// Guarda el laboratorio para que abra rápido y funcione sin internet. Cambiá VERSION cuando publiques cambios:
// la app se actualiza sola la próxima vez que se abre.
const VERSION = 'lab-v2-2026-12-11-mar';
const CORE = ['./', 'index.html', 'manifest.webmanifest', 'js/main.js', 'js/world.js', 'js/rig.js', 'js/crew.js', 'js/work.js', 'js/data.js', 'js/chat.js',
  'vendor/three.module.min.js', 'vendor/addons/loaders/GLTFLoader.js', 'vendor/addons/utils/BufferGeometryUtils.js', 'vendor/addons/geometries/RoundedBoxGeometry.js', 'vendor/addons/utils/SkeletonUtils.js',
  'icons/icon-192.png', 'icons/icon-512.png',
  ...['varela', 'rios', 'quiroga', 'sosa', 'brandt'].flatMap(i => [`avatars/${i}.glb`, `avatars/${i}_eye.png`])];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(CORE)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.hostname.includes('generativelanguage.googleapis.com')) return;   // Gemini nunca pasa por el caché
  if (u.origin === location.origin) {
    // código: primero la red (para tener lo último), si no hay internet, el caché
    e.respondWith(fetch(e.request).then(r => { const cp = r.clone(); caches.open(VERSION).then(c => c.put(e.request, cp)); return r; }).catch(() => caches.match(e.request)));
  } else if (u.hostname.includes('fonts.')) {
    e.respondWith(caches.match(e.request).then(m => m || fetch(e.request).then(r => { const cp = r.clone(); caches.open(VERSION).then(c => c.put(e.request, cp)); return r; })));
  }
});
