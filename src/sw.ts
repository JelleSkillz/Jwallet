/// <reference lib="webworker" />
import {precacheAndRoute, cleanupOutdatedCaches} from 'workbox-precaching';
import {registerRoute} from 'workbox-routing';
import {CacheFirst} from 'workbox-strategies';
import {ExpirationPlugin} from 'workbox-expiration';

declare const self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<{url: string; revision: string | null}>;
};

const SHARED_CACHE_NAME = 'ticketkluis-shared-inbox';
const SHARED_PAYLOAD_URL = '/__shared_ticket_payload';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST || []);

registerRoute(
  ({url}) =>
    url.origin === 'https://fonts.googleapis.com' || url.origin === 'https://fonts.gstatic.com',
  new CacheFirst({
    cacheName: 'ticketkluis-fonts-cache',
    plugins: [
      new ExpirationPlugin({
        maxEntries: 20,
        maxAgeSeconds: 60 * 60 * 24 * 365,
      }),
    ],
  }),
);

// Web Share Target handler: accepts shared PDFs or images from Gmail / Android apps
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method === 'POST' && url.pathname === '/share-target') {
    event.respondWith(
      (async () => {
        try {
          const formData = await event.request.formData();
          const fileEntry = formData.get('ticket');
          const title = String(formData.get('title') || '');
          const text = String(formData.get('text') || '');

          const cache = await caches.open(SHARED_CACHE_NAME);

          if (fileEntry instanceof File && fileEntry.size > 0) {
            const headers = new Headers({
              'Content-Type': fileEntry.type || 'application/octet-stream',
              'X-Shared-Filename': encodeURIComponent(fileEntry.name || 'gedeeld-ticket'),
              'X-Shared-Title': encodeURIComponent(title),
              'X-Shared-Text': encodeURIComponent(text),
            });
            await cache.put(SHARED_PAYLOAD_URL, new Response(fileEntry, {headers}));
            return Response.redirect('/?shared=1', 303);
          }

          if (title || text) {
            const headers = new Headers({
              'Content-Type': 'text/plain; charset=utf-8',
              'X-Shared-Filename': encodeURIComponent('gedeelde-tekst.txt'),
              'X-Shared-Title': encodeURIComponent(title),
              'X-Shared-Text': encodeURIComponent(text),
            });
            await cache.put(SHARED_PAYLOAD_URL, new Response(`${title}\n${text}`, {headers}));
            return Response.redirect('/?shared=1', 303);
          }
        } catch (err) {
          console.error('Web Share Target error:', err);
        }
        return Response.redirect('/', 303);
      })(),
    );
  }
});
