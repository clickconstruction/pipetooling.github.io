// While a new build's worker waits: which worker answers (a) a second tab opened beside the first, (b) a new tab after every tab is closed?
// Usage: node scripts/precache/tab.mjs <port> <distA> <distB>   (against serve.mjs)
import { chromium } from '@playwright/test'
const [port, distA, distB] = process.argv.slice(2)
const base = `http://127.0.0.1:${port}`
const ctl = async (q) => (await fetch(`${base}/__ctl?${q}`)).json()
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const reg = (page) => page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return { controlled: !!navigator.serviceWorker.controller, active: r?.active?.state ?? null, waiting: r?.waiting?.state ?? null, installing: r?.installing?.state ?? null, script: [...document.scripts].map((s) => s.src).find((s) => /assets\/index-/.test(s))?.split('/').pop() } })
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1'] })
const context = await browser.newContext()
await ctl(`root=${distA}&reset`)
const one = await context.newPage()
await one.goto(base + '/', { waitUntil: 'load' })
for (;;) { if ((await reg(one)).active === 'activated') break; await sleep(300) }
await ctl(`root=${distB}`)
await one.reload({ waitUntil: 'load' })
for (;;) { const r = await reg(one); if (r.waiting === 'installed') break; await sleep(300) }
await sleep(1000)
await ctl('reset')
const two = await context.newPage()
await two.goto(base + '/jobs', { waitUntil: 'load' }); await sleep(2000)
const beside = { ...(await reg(two)), host: await ctl('urls&reset') }
console.log('a second tab beside the first:', JSON.stringify({ controlled: beside.controlled, active: beside.active, waiting: beside.waiting, entry: beside.script, hostWasAskedFor: beside.host.urls }))
await one.close(); await two.close(); await sleep(3000)
const three = await context.newPage()
await three.goto(base + '/jobs', { waitUntil: 'load' }); await sleep(2500)
const after = { ...(await reg(three)), host: await ctl('urls&reset') }
console.log('a new tab after every tab was closed:', JSON.stringify({ controlled: after.controlled, active: after.active, waiting: after.waiting, entry: after.script, hostWasAskedFor: after.host.urls.slice(0, 12), hostFiles: after.host.urls.length }))
await browser.close()
