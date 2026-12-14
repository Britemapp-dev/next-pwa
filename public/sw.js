const cacheName = 'britemapp-offline-v1'

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(cacheName).then((cache) => cache.add('/offline.html')))
})

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url)
  if (event.request.mode !== 'navigate' || url.origin !== self.location.origin) return

  event.respondWith(
    fetch(event.request).catch(async () => {
      const cache = await caches.open(cacheName)
      return (await cache.match('/offline.html')) ?? Response.error()
    }),
  )
})
