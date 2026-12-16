/// <reference lib="webworker" />

import { cleanupOutdatedCaches, PrecacheController, PrecacheRoute } from 'workbox-precaching'
import { NavigationRoute, registerRoute } from 'workbox-routing'
import { clientsClaim } from 'workbox-core'
import { notificationClickHref, notificationClickWindow } from './lib/notificationClick'
import { installPrecache, precacheCacheModes } from './lib/precacheInstall'

declare let self: ServiceWorkerGlobalScope

// Every file the build names is held on the device and answered from there. The list, the cache, its keys and
// the route are Workbox's. The install loop is ours (v2.8995, punch list #455, step 2): Workbox's own asks for
// one file at a time and ends on the first bad answer, so a first install ran for minutes and one 503 among
// about 1,000 files left the device with no worker. `installPrecache` asks for six at a time and gives a file
// three tries. It still ends well only when every file is held, so a worker in charge holds its whole build.
const buildList = self.__WB_MANIFEST
const precache = new PrecacheController()
precache.addToCacheList(buildList)
registerRoute(new PrecacheRoute(precache))
cleanupOutdatedCaches()

const cacheModes = precacheCacheModes(buildList, self.location.href)

self.addEventListener('install', (event) => {
  event.waitUntil(
    installPrecache(
      [...precache.getURLsToCacheKeys()],
      // One file, by Workbox's own one-file handler: a file already held is left alone, a good answer is put in
      // the cache under its key, and anything else rejects.
      ([url, cacheKey]) =>
        Promise.all(
          precache.strategy.handleAll({
            params: { cacheKey },
            request: new Request(url, {
              integrity: precache.getIntegrityForCacheKey(cacheKey),
              cache: cacheModes.get(url) ?? 'default',
              credentials: 'same-origin',
            }),
            event,
          }),
        ),
      ([url]) => url,
    ),
  )
})

// On taking charge, the files of the build before this one leave the cache. Workbox's own step, unchanged.
self.addEventListener('activate', (event) => {
  void precache.activate(event)
})

// SPA: deep links (e.g. /dashboard) are not files on GitHub Pages — serve precached index.html for navigations.
// Denylist real static documents (e.g. /task-install.html, the Add Task install page) so they are served
// as themselves and iOS reads their baked-in manifest at "Add to Home Screen" time.
try {
  const navigationHandler = precache.createHandlerBoundToURL('/index.html')
  // /fix and /fix-cache.html are the escape hatches when the app itself is
  // wedged — never let the SPA shell swallow them (v2.1050).
  registerRoute(
    new NavigationRoute(navigationHandler, {
      // /g/<slug>/ are the static help share pages (v2.3147) — real HTML on the
      // server, not app routes; the shell would 404 them for a signed-in phone.
      // /g/s/<token> is a signing code's short address (v2.9162, punch list #471): no file on the server, so the
      // server answers with today's shell. It rides on /g/ so that a phone holding an OLDER copy of this worker,
      // any copy since v2.3147, also hands it to the network. Never take /g/ off this list.
      // /to-dos/… are the mock-up pages the build copies beside the app (v2.3558) — real
      // files on the server, opened from the Punch list; the shell must not swallow them.
      // /privacy and /terms are the two public pages Google's sign-in screen links to (v2.8672): real
      // HTML a reader with no account opens, so the shell must not swallow them either.
      denylist: [/^\/task-install\.html$/, /^\/fix(?:\/|$)/, /^\/fix-cache\.html$/, /^\/g\//, /^\/to-dos\//, /^\/show\.html$/, /^\/privacy(?:\/|$)/, /^\/terms(?:\/|$)/],
    }),
  )
} catch {
  // Precache may not include index yet during unusual warmups; 404.html fallback still applies
}

// Take control when activated (prompt mode: skipWaiting only when client requests via message)
clientsClaim()

// Handle SKIP_WAITING message from client (when user clicks Reload to update)
self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') {
    self.skipWaiting()
  }
})

// Web Push: show notification when push message received
self.addEventListener('push', (event: PushEvent) => {
  const data = (event.data?.json() || {}) as { title?: string; body?: string; url?: string; tag?: string }
  const title = data.title || 'ClickTooling'
  const options = {
    body: data.body,
    icon: '/favicon.svg',
    data: { url: data.url },
    tag: data.tag || 'workflow',
    renotify: true,
  } as NotificationOptions
  event.waitUntil(self.registration.showNotification(title, options))
})

// Web Push: open app when notification is clicked. Pushes carry a path ('/checklist'),
// resolved against this origin before anything parses it (v2.4323).
self.addEventListener('notificationclick', (event: NotificationEvent) => {
  event.notification.close()
  const href = notificationClickHref(event.notification.data?.url, self.location.origin)
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (clientList) => {
      const client = notificationClickWindow(clientList, href)
      if (client) {
        await Promise.allSettled([client.focus(), client.navigate(href)])
        return
      }
      if (self.clients.openWindow) {
        await self.clients.openWindow(href)
      }
    })
  )
})
