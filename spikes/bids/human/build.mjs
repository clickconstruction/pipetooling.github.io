// Compile the actual Trades and GC pages with preview-only data sources.
// This build is independent of the app config, deployment plugins and environment.
import { resolve, dirname } from 'node:path'
import { gzipSync } from 'node:zlib'
import { build } from 'vite'
import { focusedTab } from './focusedTab.mjs'
import { fileURLToPath } from 'node:url'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
const here = (path) => fileURLToPath(new URL(path, import.meta.url))
const fixture = here('./fixture.ts')
const result = await build({
  configFile: false,
  envFile: false,
  publicDir: false,
  esbuild: { jsx: 'automatic' },
  root: here('./'),
  resolve: { alias: { '@': here('../../../src') } },
  plugins: [
    {
      name: 'sample-bids',
      enforce: 'pre',
      transform: focusedTab,
      resolveId(id, importer) {
        if (importer && /(?:supabase|useAuth)(?:\.tsx?)?$/.test(id)) {
          const path = resolve(dirname(importer), id).replace(/\.tsx?$/, '')
          if (
            path === here('../../../src/lib/supabase') ||
            path === here('../../../src/hooks/useAuth')
          )
            return fixture
        }
        if (id === 'virtual:app-version') return '\0preview-version'
      },
      async load(id) {
        // Submittals normally fetches the print logo on mount. Embed it
        // instead so the disconnected workspace never requests that URL.
        if (
          id === here('../../../src/lib/submittals/procurementSheetAssets.ts')
        ) {
          const source = await readFile(id, 'utf8')
          const logo = await readFile(
            here('../../../public/brand/click-plum.png'),
            'base64',
          )
          return source.replace(
            'loadPublicImageDataUrl(PROCUREMENT_SHEET_LOGO)',
            JSON.stringify('data:image/png;base64,' + logo),
          )
        }
        if (
          id === here('../../../src/lib/supabase.ts') ||
          id === here('../../../src/hooks/useAuth.ts')
        )
          throw new Error('Production module loaded ' + id)
        if (id === '\0preview-version') return 'export default null'
      },
    },
  ],
  define: {
    'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(
      'https://preview.invalid',
    ),
    'process.env.NODE_ENV': JSON.stringify('production'),
  },
  build: {
    write: false,
    cssCodeSplit: false,
    reportCompressedSize: false,
    lib: { entry: here('./entry.jsx'), name: 'HumanBids', formats: ['iife'] },
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
})
const files = [result].flat().flatMap((o) => o.output)
const js = files.find((f) => f.type === 'chunk' && f.isEntry)
if (
  !js ||
  Object.keys(js.modules).some((path) =>
    /\/src\/(lib\/supabase\.ts|hooks\/useAuth\.tsx?)$/.test(path),
  )
)
  throw new Error('Expected a completely local preview')
const css = files
  .filter((f) => f.type === 'asset' && f.fileName.endsWith('.css'))
  .map((f) => f.source)
  .join('')
const html =
  '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src &apos;none&apos;; script-src &apos;unsafe-inline&apos;; style-src &apos;unsafe-inline&apos;; img-src data: blob:; font-src data:; form-action &apos;none&apos;; base-uri &apos;none&apos;"><style>' +
  css +
  '</style></head><body><div id="root"></div><script id="samples" type="application/json">__BID_SAMPLES__</script><script>' +
  // Keep preferences in memory, isolated from the actual app and browser storage.
  `if(window.frameElement?.bidPreview){
    for(const key of ['localStorage','sessionStorage']){
      const map=key==='localStorage'?window.frameElement.bidPreview.preferences:new Map();
      const memory={get length(){return map.size},getItem(k){return map.get(k)??null},setItem(k,v){map.set(k,String(v))},removeItem(k){map.delete(k)},clear(){map.clear()},key(i){return Array.from(map.keys())[i]??null}};
      Object.defineProperty(window,key,{value:memory})
    }
  };` +
  js.code.replace(/<\/script/gi, '<\\/script') +
  '</script></body></html>'
await mkdir(here('../.cache'), { recursive: true })
await writeFile(
  here('../.cache/workspace.txt'),
  gzipSync(html).toString('base64'),
)
