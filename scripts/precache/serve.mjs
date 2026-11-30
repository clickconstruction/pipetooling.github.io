// A static server that answers as GitHub Pages does (an unknown path gets 404.html with status 404),
// counts what it serves, and can be told to fail a file or to swap to another frozen build (a deploy).
// Usage: node scripts/precache/serve.mjs <dist> <port> [delayMs]
//   /__ctl?down=1|0   /__ctl?stats   /__ctl?reset   /__ctl?root=<dir>   /__ctl?fail=<substring>&times=1&status=503   /__ctl?delay=<ms>
import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { join, extname, normalize } from 'node:path'
let root = process.argv[2]; const port = Number(process.argv[3] || 4790); let delay = Number(process.argv[4] || 0)
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.wasm': 'application/wasm', '.ico': 'image/x-icon' }
const fresh = () => ({ requests: 0, ok: 0, notFound: 0, failed: 0, bytes: 0, maxAtOnce: 0, urls: [] })
let stats = fresh()
let fail = null, down = false, inFlight = 0
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x')
  if (url.pathname === '/__ctl') {
    const q = url.searchParams
    if (q.has('root')) root = q.get('root')
    if (q.has('fail')) fail = { match: q.get('fail'), times: Number(q.get('times') || 1), status: Number(q.get('status') || 503) }
    if (q.has('delay')) delay = Number(q.get('delay'))
    const snapshot = JSON.stringify({ ...stats, urls: q.has('urls') ? stats.urls : undefined, root })
    if (q.has('down')) down = q.get('down') === '1'
    if (q.has('reset')) stats = fresh()
    res.writeHead(200, { 'content-type': 'application/json' }); res.end(snapshot); return
  }
  if (down) { req.socket.destroy(); return }
  inFlight++; stats.maxAtOnce = Math.max(stats.maxAtOnce, inFlight); res.on('close', () => { inFlight-- })
  if (delay) await sleep(delay)
  stats.requests++; stats.urls.push(url.pathname)
  if (fail && fail.times > 0 && url.pathname.includes(fail.match)) {
    fail.times--; stats.failed++
    res.writeHead(fail.status, { 'content-type': 'text/plain' }); res.end('made-up failure'); return
  }
  let path = normalize(join(root, decodeURIComponent(url.pathname)))
  if (!path.startsWith(root)) { res.writeHead(403); res.end(); return }
  try {
    let s = await stat(path)
    if (s.isDirectory()) { path = join(path, 'index.html'); s = await stat(path) }
    const body = await readFile(path)
    stats.ok++; stats.bytes += body.length
    // Pages sends max-age=600 on everything; sw.js is fetched past the HTTP cache by the browser anyway.
    res.writeHead(200, { 'content-type': types[extname(path)] || 'application/octet-stream', 'cache-control': 'max-age=600' }); res.end(body)
  } catch {
    stats.notFound++
    try { const body = await readFile(join(root, '404.html')); stats.bytes += body.length; res.writeHead(404, { 'content-type': types['.html'] }); res.end(body) }
    catch { res.writeHead(404); res.end('not found') }
  }
}).listen(port, '127.0.0.1', () => console.log(`serving ${root} on http://127.0.0.1:${port}`))
