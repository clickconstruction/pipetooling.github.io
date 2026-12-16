// Does a build under plain names and an import map open (punch list #455, step 3)? Against serve.mjs.
// Usage: node scripts/precache/open.mjs <port> [chromium|webkit]
// Each page is opened signed out with no service worker, so every script comes from the server and the server's
// own log can be read: every /assets/*.js asked for must be a hashed name, and none may answer 404.
// The last visit is an old browser: every page it is handed has its import map taken out, a reload's too, and the
// browser says it has none. It must read the notice from src/lib/stableChunkNames.ts, with no reload, in place of
// a blank page. Nothing leaves 127.0.0.1. PLAYWRIGHT_EXECUTABLE names a browser to use in place of Playwright's own.
import { chromium, webkit } from '@playwright/test'
const [port, engine = 'chromium'] = process.argv.slice(2)
const base = `http://127.0.0.1:${port}`
const ctl = async (q) => (await fetch(`${base}/__ctl?${q}`)).json()
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const HASHED = /-[A-Za-z0-9_-]{8}\.js$/
const browser = await { chromium, webkit }[engine].launch({ headless: true, executablePath: process.env.PLAYWRIGHT_EXECUTABLE || undefined })
const out = {}
let bad = 0
async function visit(path, { old = false } = {}) {
  await ctl('reset')
  const context = await browser.newContext({ serviceWorkers: 'block' })
  // Every host but this machine is refused, so the page's fonts and its made-up database never hold a load open.
  await context.route((url) => !url.href.startsWith(base), (route) => route.abort())
  if (old) {
    await context.addInitScript(() => { HTMLScriptElement.supports = () => false })
    await context.route((url) => url.href.startsWith(base), async (route) => {
      if (route.request().resourceType() !== 'document') return route.fallback()
      const response = await route.fetch()
      await route.fulfill({ response, body: (await response.text()).replace(/<script type="importmap">.*?<\/script>/s, '') })
    })
  }
  const page = await context.newPage()
  const errors = []
  let loads = 0
  page.on('framenavigated', (frame) => { if (frame === page.mainFrame()) loads++ })
  page.on('pageerror', (e) => errors.push(String(e.message).slice(0, 120)))
  await page.goto(base + path, { waitUntil: 'commit' })
  await sleep(old ? 4000 : 6000)
  const drew = await page.evaluate(() => ({
    children: document.querySelector('#root')?.childElementCount ?? 0,
    says: (document.querySelector('#root')?.innerText || '').replace(/\s+/g, ' ').slice(0, 90),
    notice: document.querySelector('#root > p[role=alert], #root > [data-entry-load-guard]')?.textContent ?? null,
    preloads: [...document.querySelectorAll('link[rel=modulepreload]')].map((link) => link.getAttribute('href')),
  }))
  const served = await ctl('stats&urls')
  const scripts = served.urls.filter((url) => /^\/assets\/.*\.js$/.test(url))
  await context.close()
  return { drew, loads, scripts, plain: scripts.filter((url) => !HASHED.test(url)), plainPreloads: drew.preloads.filter((href) => !HASHED.test(href)), errors }
}
for (const path of ['/', '/hazmat-notice', '/estimate/terms', '/show.html']) {
  const v = await visit(path)
  const ok = v.drew.children > 0 && v.drew.notice == null && v.plain.length === 0 && v.plainPreloads.length === 0 && v.errors.length === 0
  if (!ok) bad++
  out[path] = { ok, says: v.drew.says, scriptsAsked: v.scripts.length, plainNamesAsked: v.plain.slice(0, 3), preloads: v.drew.preloads.length, plainPreloads: v.plainPreloads.length, errors: v.errors.slice(0, 2) }
}
for (const path of ['/', '/show.html']) {
  const v = await visit(path, { old: true })
  const ok = v.drew.notice != null && v.drew.notice.startsWith('This browser is too old') && v.loads === 1
  if (!ok) bad++
  out[`${path} in a browser with no import maps`] = { ok, notice: v.drew.notice, loads: v.loads, plainNamesAsked: v.plain.length }
}
// A browser that has import maps and cannot say so (Chrome 89 to 95) still draws the app, with no notice.
{
  const context = await browser.newContext({ serviceWorkers: 'block' })
  await context.route((url) => !url.href.startsWith(base), (route) => route.abort())
  await context.addInitScript(() => { HTMLScriptElement.supports = undefined })
  const page = await context.newPage()
  await page.goto(base + '/', { waitUntil: 'commit' })
  await sleep(6000)
  const state = await page.evaluate(() => ({ children: document.querySelector('#root')?.childElementCount ?? 0, notice: document.querySelector('#root > p[role=alert]')?.textContent ?? null }))
  const ok = state.children > 0 && state.notice == null
  if (!ok) bad++
  out['/ in a browser that cannot say it has import maps'] = { ok, ...state }
  await context.close()
}
await browser.close()
console.log(engine, JSON.stringify(out, null, 1))
process.exit(bad ? 1 : 0)
