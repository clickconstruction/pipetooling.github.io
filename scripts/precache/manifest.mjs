// What the worker's precache names, read from a built dist/sw.js. No browser, no network.
// Usage: node scripts/precache/manifest.mjs <dist> [<older dist>]   (with an older dist: what a device holding it must fetch)
import { readFileSync, statSync, existsSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { join } from 'node:path'

export function readManifest(dist) {
  const sw = readFileSync(join(dist, 'sw.js'), 'utf8')
  const entries = []
  const re = /\{(?:"?url"?:"([^"]+)","?revision"?:(null|"[^"]*")|"?revision"?:(null|"[^"]*"),"?url"?:"([^"]+)")\}/g
  let m
  while ((m = re.exec(sw))) {
    const url = m[1] ?? m[4]
    const revision = (m[2] ?? m[3]) === 'null' ? null : (m[2] ?? m[3]).slice(1, -1)
    entries.push({ url, revision, key: revision ? `${url}?${revision}` : url })
  }
  return entries
}
const kindOf = (url) => {
  if (/^assets\/index-[^/]+\.js$/.test(url)) return 'the entry script'
  if (/\.js$/.test(url)) return 'other scripts (pages, windows, shared code)'
  if (/\.css$/.test(url)) return 'styles'
  if (/\.html$/.test(url)) return 'pages (html)'
  if (/\.(png|jpe?g|svg|webp|gif|ico)$/.test(url)) return 'images'
  if (/\.(wasm|mjs|bcmap|pfb|ttf|woff2?)$/.test(url) || /pdfjs/.test(url)) return 'pdf engine and its data'
  return 'other'
}
function sizes(dist, entries) {
  let raw = 0, gz = 0
  for (const e of entries) {
    const p = join(dist, e.url)
    if (!existsSync(p)) continue
    const buf = readFileSync(p)
    raw += buf.length
    gz += /\.(js|css|html|svg|json|mjs|webmanifest|txt|map)$/.test(e.url) ? gzipSync(buf, { level: 6 }).length : buf.length
  }
  return { raw, gz }
}
const mb = (n) => (n / 1e6).toFixed(1) + ' MB'
export function report(dist, older) {
  const entries = readManifest(dist)
  const out = { dist, at: existsSync(join(dist, 'FROZEN_AT')) ? readFileSync(join(dist, 'FROZEN_AT'), 'utf8').trim() : '?', files: entries.length, ...sizes(dist, entries), kinds: {}, biggest: [] }
  for (const e of entries) (out.kinds[kindOf(e.url)] ??= []).push(e)
  out.kinds = Object.fromEntries(Object.entries(out.kinds).map(([k, v]) => [k, { files: v.length, ...sizes(dist, v) }]))
  out.biggest = entries.map((e) => ({ url: e.url.replace(/-[A-Za-z0-9_-]{8}\./, '-HASH.'), raw: statSync(join(dist, e.url)).size })).sort((a, b) => b.raw - a.raw).slice(0, 8)
  if (older) {
    const had = new Set(readManifest(older).map((e) => e.key))
    const fresh = entries.filter((e) => !had.has(e.key))
    out.update = { from: readFileSync(join(older, 'FROZEN_AT'), 'utf8').trim(), files: fresh.length, ...sizes(dist, fresh), kept: entries.length - fresh.length }
  }
  return out
}
if (import.meta.url === `file://${process.argv[1]}`) {
  const r = report(process.argv[2], process.argv[3])
  console.log(`build ${r.at}: the precache names ${r.files} files, ${mb(r.raw)} on disk, ${mb(r.gz)} gzipped`)
  for (const [k, v] of Object.entries(r.kinds).sort((a, b) => b[1].raw - a[1].raw)) console.log(`  ${String(v.files).padStart(5)} files ${mb(v.raw).padStart(9)} ${mb(v.gz).padStart(9)} gz  ${k}`)
  console.log('  biggest:'); for (const b of r.biggest) console.log(`    ${mb(b.raw).padStart(8)}  ${b.url}`)
  if (r.update) console.log(`a device holding build ${r.update.from} fetches ${r.update.files} files, ${mb(r.update.raw)} (${mb(r.update.gz)} gz); ${r.update.kept} are already on it`)
}
