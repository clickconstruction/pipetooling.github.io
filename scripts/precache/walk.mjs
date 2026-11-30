// The precache measure (punch list #455): drive a headless Chrome with a new profile through each kind of visit
// against serve.mjs, and print what the server served.
// Usage: node scripts/precache/walk.mjs <port> <distA> <distB> [first,failed,signin,password,link]
// distA is the older frozen build, distB the newer (build-frozen.sh makes both). Nothing leaves 127.0.0.1.
// `signin` is a sign-in as the app makes it since v2.8990: a reload alone. `password` and `link` are the clears
// the two roads made before it, kept so the cost they had can be read again.
import { chromium } from '@playwright/test'
import { readManifest } from './manifest.mjs'
const [port, distA, distB, only] = process.argv.slice(2)
const base = `http://127.0.0.1:${port}`
const ctl = async (q) => (await fetch(`${base}/__ctl?${q}`)).json()
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
// Every host but this machine is unknown to the browser, so nothing leaves it. A route handler would do the same
// and switch the browser's own HTTP cache off, which counts a page's files twice.
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1'] })
const results = {}
async function fresh() {
  const context = await browser.newContext()
  const page = await context.newPage()
  return { context, page }
}
const state = (page) => page.evaluate(async () => {
  const r = await navigator.serviceWorker.getRegistration()
  let cached = 0
  for (const k of await caches.keys()) cached += (await (await caches.open(k)).keys()).length
  return { controlled: !!navigator.serviceWorker.controller, active: r?.active?.state ?? null, waiting: r?.waiting?.state ?? null, installing: r?.installing?.state ?? null, cached, drew: (document.querySelector('#root')?.childElementCount ?? 0) > 0 }
})
async function until(page, test, ms = 180_000) {
  const start = Date.now()
  for (;;) {
    let s
    try { s = await state(page) } catch { s = null }
    if (s && test(s)) return { ...s, seconds: +((Date.now() - start) / 1000).toFixed(1) }
    if (Date.now() - start > ms) return { ...(s ?? {}), seconds: 'timed out' }
    await sleep(250)
  }
}
const served = (s) => ({ files: s.ok, bytesMB: +(s.bytes / 1e6).toFixed(1), notFound: s.notFound, failed: s.failed, maxAtOnce: s.maxAtOnce })
const scenarios = {
  // 1. A device that has never opened the app, then the same device opening it again.
  async first() {
    await ctl(`root=${distA}&reset`)
    const { context, page } = await fresh()
    await page.goto(base + '/', { waitUntil: 'load' })
    const draw = served(await ctl('stats'))
    const done = await until(page, (s) => s.active === 'activated' && !s.installing)
    const install = served(await ctl('reset'))
    await page.reload({ waitUntil: 'load' }); await sleep(3000)
    const again = served(await ctl('reset'))
    // 2. A deploy: the server now holds the newer build.
    await ctl(`root=${distB}`)
    await page.reload({ waitUntil: 'load' })
    const waiting = await until(page, (s) => s.waiting === 'installed')
    const update = served(await ctl('reset'))
    await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).waiting.postMessage({ type: 'SKIP_WAITING' }))
    await sleep(4000)
    let after; try { after = await state(page) } catch { await sleep(2000); after = await state(page) }
    await context.close()
    return { pageDrewOn: draw, installDone: { ...install, seconds: done.seconds, cached: done.cached }, returningVisit: again, newBuild: { ...update, seconds: waiting.seconds, cachedWhileWaiting: waiting.cached, cachedAfterTakeover: after.cached } }
  },
  // 3. One file answers 503 once during a first install.
  async failed() {
    const manifest = readManifest(distA)
    const victim = manifest[Math.floor(manifest.length / 2)].url
    await ctl(`root=${distA}&reset&fail=${encodeURIComponent(victim)}&times=1`)
    const { context, page } = await fresh()
    await page.goto(base + '/', { waitUntil: 'load' })
    const start = Date.now()
    while ((await ctl('stats')).failed < 1 && Date.now() - start < 120_000) await sleep(250)
    await sleep(3000)
    const afterFail = await state(page)
    const firstPass = served(await ctl('reset'))
    await sleep(5000)
    const idle = served(await ctl('reset'))
    await page.reload({ waitUntil: 'load' })
    const done = await until(page, (s) => s.active === 'activated' && !s.installing)
    const secondPass = served(await ctl('reset'))
    await context.close()
    return { failedFileWasNumber: Math.floor(manifest.length / 2) + 1, of: manifest.length, firstPass, stateAfterFailure: afterFail, triedAgainByItselfIn5s: idle.files > 0, secondPassOnReload: { ...secondPass, seconds: done.seconds, cached: done.cached } }
  },
  // 4. A sign-in since v2.8990: the session lands and the page reloads, with nothing cleared.
  async signin() {
    await ctl(`root=${distA}&reset`)
    const { context, page } = await fresh()
    await page.goto(base + '/', { waitUntil: 'load' })
    const before = await until(page, (s) => s.active === 'activated' && !s.installing)
    await page.reload({ waitUntil: 'load' }); await sleep(1500)
    await ctl('reset')
    await page.reload({ waitUntil: 'load' }); await sleep(3000)
    const after = await state(page)
    const fetched = served(await ctl('reset'))
    await ctl('down=1')
    let offline
    try { await page.reload({ waitUntil: 'load', timeout: 15000 }); await sleep(1500); offline = (await state(page)).drew ? 'the app drew' : 'a blank page' } catch (e) { offline = 'the page did not load: ' + String(e.message).split('\n')[0].slice(0, 80) }
    await ctl('down=0')
    await context.close()
    return { cachedBefore: before.cached, reloadAfterSignIn: { ...fetched, cached: after.cached, controlled: after.controlled }, offlineAfterSignIn: offline }
  },
  // 5. Before v2.8990, the password road's clear: every cache deleted, the worker left registered, reload.
  async password() {
    await ctl(`root=${distA}&reset`)
    const { context, page } = await fresh()
    await page.goto(base + '/', { waitUntil: 'load' })
    await until(page, (s) => s.active === 'activated' && !s.installing)
    await page.reload({ waitUntil: 'load' }); await sleep(1500)
    await ctl('reset')
    await page.evaluate(() => caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k)))))
    await page.reload({ waitUntil: 'load' }); await sleep(8000)
    const after = await state(page)
    const fetched = served(await ctl('reset'))
    await page.reload({ waitUntil: 'load' }); await sleep(3000)
    const nextLoad = served(await ctl('reset'))
    const stateNextLoad = await state(page)
    await ctl('down=1')
    let offline
    try { await page.reload({ waitUntil: 'load', timeout: 15000 }); await sleep(1500); offline = (await state(page)).drew ? 'the app drew' : 'a blank page' } catch (e) { offline = 'the page did not load: ' + String(e.message).split('\n')[0].slice(0, 80) }
    await ctl('down=0')
    await context.close()
    // Control: the same offline reload with the caches left alone.
    await ctl(`root=${distA}&reset`)
    const c = await fresh()
    await c.page.goto(base + '/', { waitUntil: 'load' })
    await until(c.page, (s) => s.active === 'activated' && !s.installing)
    await c.page.reload({ waitUntil: 'load' }); await sleep(1500)
    await ctl('down=1')
    let control
    try { await c.page.reload({ waitUntil: 'load', timeout: 15000 }); await sleep(1500); control = (await state(c.page)).drew ? 'the app drew' : 'a blank page' } catch (e) { control = 'the page did not load: ' + String(e.message).split('\n')[0].slice(0, 80) }
    await ctl('down=0')
    await c.context.close()
    return { reloadAfterClear: { ...fetched, state: after }, loadAfterThat: { ...nextLoad, state: stateNextLoad }, offlineAfterClear: offline, offlineWithCachesKept: control }
  },
  // 6. Before v2.8990, the link road's wipe (hardReload.ts): unregister, delete every cache, reload.
  async link() {
    await ctl(`root=${distA}&reset`)
    const { context, page } = await fresh()
    await page.goto(base + '/', { waitUntil: 'load' })
    await until(page, (s) => s.active === 'activated' && !s.installing)
    await ctl('reset')
    await page.evaluate(async () => {
      for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister()
      for (const k of await caches.keys()) await caches.delete(k)
    })
    await page.reload({ waitUntil: 'load' })
    const done = await until(page, (s) => s.active === 'activated' && !s.installing)
    const fetched = served(await ctl('reset'))
    await context.close()
    return { reloadAfterWipe: { ...fetched, seconds: done.seconds, cached: done.cached } }
  },
}
for (const name of (only ? only.split(',') : Object.keys(scenarios))) {
  try { results[name] = await scenarios[name]() } catch (e) { results[name] = { error: String(e.message).split('\n')[0] } }
  console.log(name, JSON.stringify(results[name], null, 1))
}
await browser.close()
