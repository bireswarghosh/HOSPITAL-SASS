/* Service worker for hospital public profile cards (/v/*).
 *
 * Kept deliberately small: network-first for page navigations (with the last
 * good copy as the offline fallback) and cache-first for images, so an
 * installed profile card still opens with its logo when the network drops.
 * Registration happens from the public card itself (PwaRegister) and only
 * when the hospital enabled the PWA option.
 */
const CACHE = 'review-social-v1'

self.addEventListener('install', () => {
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys()
      await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
      await self.clients.claim()
    })(),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE)
        try {
          const fresh = await fetch(request)
          cache.put(request, fresh.clone())
          return fresh
        } catch {
          const hit = await cache.match(request)
          return hit || Response.error()
        }
      })(),
    )
    return
  }

  if (request.destination === 'image') {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE)
        const hit = await cache.match(request)
        if (hit) return hit
        try {
          const fresh = await fetch(request)
          cache.put(request, fresh.clone())
          return fresh
        } catch {
          return Response.error()
        }
      })(),
    )
  }
})
