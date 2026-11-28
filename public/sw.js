const CACHE = 'mutoku-v1'
const SHELL = ['/', '/offline']

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)))
  self.skipWaiting()
})

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    )
  )
  self.clients.claim()
})

self.addEventListener('fetch', (e) => {
  const { request } = e
  if (request.method !== 'GET') return

  if (request.destination === 'document') {
    e.respondWith(fetch(request).catch(() => caches.match('/offline')))
    return
  }
  if (request.url.includes('/_next/static/')) {
    e.respondWith(caches.match(request).then((r) => r || fetch(request)))
  }
})
