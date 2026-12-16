/**
 * A new build renames only the scripts that changed (punch list #455, step 3).
 *
 * Until this, a script's bytes held the hashed names of the scripts it imports. 711 of 996 scripts import the
 * entry script, and the entry names every page, so they formed a ring: a change to any one script renamed 741,
 * and each merge cost a device 742 files (12.7 MB over the air). `manualChunks` cannot break it: a shared file
 * that opens a window by `import()` is itself imported by that window, so the ring only moves (read on the
 * build's own graph against 27 merges, the least was 192 files a merge with twice the scripts).
 *
 * So the build writes every script under a plain name (`assets/Settings.js`), and a script names its
 * neighbours by plain name. `stableChunkNamesPlugin` (vite.config.ts) then renames each file after its own
 * bytes (`assets/Settings-<hash>.js`) and puts an import map in the page, from plain name to hashed name. The
 * browser asks for the hashed name, so the host, the service worker's precache and the one release of overlap
 * the deploy keeps all see hashed, never-changing files as before. A script's bytes change only when its own
 * code does: one merge costs a device 3 to 7 files.
 *
 * The pieces here are pure, so they are tested without a build. Import maps are in Safari from iOS 16.4,
 * Chrome 89 and Firefox 108; a browser without them reads `NO_IMPORT_MAP_WORDS` in place of a blank page.
 */

/** Vite's own module that preloads what a lazy script imports. Its id and its one line are read, not guessed. */
export const PRELOAD_HELPER_ID = '\0vite/preload-helper.js'
const PRELOAD_HELPER_WAS = 'const assetsURL = function(dep) { return "/"+dep }'
const PRELOAD_HELPER_IS =
  'let __plainNames;const assetsURL = function(dep) { const u = "/"+dep; if (!__plainNames) { __plainNames = {}; try { const el = document.querySelector(\'script[type="importmap"]\'); if (el && HTMLScriptElement.supports && HTMLScriptElement.supports("importmap")) __plainNames = JSON.parse(el.textContent).imports || {} } catch (e) {} } return __plainNames[u] || u }'

/**
 * Vite preloads a lazy script's imports with `<link rel="modulepreload" href>`. A link's address is not read
 * through the import map, so the helper looks the plain name up in the page's own map. A Vite whose helper
 * reads otherwise fails the build here, in words, in place of preloading 404s on every device.
 */
export function preloadHelperThroughTheMap(code: string): string {
  if (!code.includes(PRELOAD_HELPER_WAS)) {
    throw new Error(
      'stable-chunk-names: Vite’s preload helper no longer holds the line this plugin rewrites. Read `preload` in vite/dist/node and bring src/lib/stableChunkNames.ts in step.',
    )
  }
  return code.replace(PRELOAD_HELPER_WAS, PRELOAD_HELPER_IS)
}

/** `assets/Settings.js` and the hash of its bytes make `assets/Settings-<hash>.js`. */
export function nameAfterBytes(fileName: string, hash: string): string {
  return fileName.replace(/\.js$/, `-${hash}.js`)
}

/** A script as the bundle lists it: its plain name, what it imports and what it names in an `import()` call. */
export type ChunkLinks = { fileName: string; imports: readonly string[]; dynamicImports: readonly string[] }

/** Every script a page can come to ask for, from the ones its own tags name. Sorted, so a map reads the same each build. */
export function scriptsReachedFrom(named: readonly string[], chunks: readonly ChunkLinks[]): string[] {
  const byName = new Map(chunks.map((chunk) => [chunk.fileName, chunk]))
  const reached = new Set(named.filter((file) => byName.has(file)))
  const queue = [...reached]
  while (queue.length > 0) {
    const chunk = byName.get(queue.pop()!)!
    for (const next of [...chunk.imports, ...chunk.dynamicImports]) {
      if (byName.has(next) && !reached.has(next)) {
        reached.add(next)
        queue.push(next)
      }
    }
  }
  return [...reached].sort()
}

/** What a browser with no import maps reads where the app would draw. Plain words (src/lib/plainWords.ts). */
export const NO_IMPORT_MAP_WORDS =
  'This browser is too old to open this page. Update your phone or your browser, then open the link again. An iPhone needs iOS 16.4 or later.'

/** Where the notice leaves its words on `window`, for the script in `index.html` that mends a lost file. */
export const NO_IMPORT_MAP_WORDS_KEY = '__noImportMapWords'

/**
 * The page's own small script for a browser with no import maps. Such a browser asks for a script by its plain
 * name, the host has no such file, and nothing draws. A browser that has import maps leaves at the first line.
 * Chrome 89 to 95 has them and cannot say so (`supports` came in 96), so there `userAgentData` answers, which
 * no Safari and no Firefox has.
 *
 * It tells two readers. The app's page has a script that hears a lost file and reloads (`entryLoadGuard.ts`):
 * it reads the words off `window` and draws them in place of four reloads that cannot help. A page with no such
 * script (`show.html`) is read once it has loaded and stayed empty.
 */
export function noImportMapNotice(): string {
  return (
    '<script>(function(){var s=window.HTMLScriptElement;if(s&&s.supports?s.supports("importmap"):navigator.userAgentData)return;' +
    `var w=window.${NO_IMPORT_MAP_WORDS_KEY}=${JSON.stringify(NO_IMPORT_MAP_WORDS)};` +
    'window.addEventListener("load",function(){setTimeout(function(){var r=document.getElementById("root");' +
    'if(!r||r.childElementCount)return;var p=document.createElement("p");p.setAttribute("role","alert");' +
    'p.style.cssText="max-width:28rem;margin:20vh auto 0;padding:0 24px;font:16px/1.5 system-ui,sans-serif";' +
    'p.textContent=w;r.appendChild(p)},1500)})})()</script>'
  )
}

const SCRIPT_ADDRESS = /((?:src|href)=")\/(assets\/[^"/]+\.js)(")/g
const FIRST_MODULE_TAG = /<script type="module"|<link rel="modulepreload"/

/**
 * A built page with its scripts renamed: each tag asks for the hashed name, and an import map of every script
 * the page can reach stands before the first tag that loads a module (a map after one is ignored). A page that
 * names no script of the bundle comes back as null and is left alone.
 */
export function pageWithImportMap(
  html: string,
  hashed: ReadonlyMap<string, string>,
  chunks: readonly ChunkLinks[],
): { html: string; mapped: number } | null {
  const named = [...html.matchAll(SCRIPT_ADDRESS)].map((match) => match[2]!).filter((file) => hashed.has(file))
  if (named.length === 0) return null
  const reached = scriptsReachedFrom(named, chunks)
  const imports: Record<string, string> = {}
  for (const file of reached) {
    const to = hashed.get(file)
    if (!to) throw new Error(`stable-chunk-names: ${file} is reached from a page and was given no hashed name`)
    imports[`/${file}`] = `/${to}`
  }
  const renamed = html.replace(SCRIPT_ADDRESS, (all, before: string, file: string, after: string) =>
    hashed.has(file) ? `${before}/${hashed.get(file)}${after}` : all,
  )
  const at = renamed.search(FIRST_MODULE_TAG)
  if (at < 0) throw new Error('stable-chunk-names: a page names a script and has no tag that loads a module')
  const map = `<script type="importmap">${JSON.stringify({ imports }).replace(/</g, '\\u003c')}</script>`
  return { html: `${renamed.slice(0, at)}${map}\n    ${noImportMapNotice()}\n    ${renamed.slice(at)}`, mapped: reached.length }
}
