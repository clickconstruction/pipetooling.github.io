import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { plainWordsFailures } from './plainWords'
import {
  nameAfterBytes,
  NO_IMPORT_MAP_WORDS,
  NO_IMPORT_MAP_WORDS_KEY,
  noImportMapNotice,
  pageWithImportMap,
  preloadHelperThroughTheMap,
  scriptsReachedFrom,
  type ChunkLinks,
} from './stableChunkNames'

const chunk = (fileName: string, imports: string[] = [], dynamicImports: string[] = []): ChunkLinks => ({ fileName, imports, dynamicImports })

// A small app: the entry names two pages, both import a shared script, and a page of its own stands apart.
const CHUNKS = [
  chunk('assets/index.js', ['assets/shared.js'], ['assets/Jobs.js', 'assets/Bids.js']),
  chunk('assets/shared.js'),
  chunk('assets/Jobs.js', ['assets/shared.js', 'assets/index.js']),
  chunk('assets/Bids.js', ['assets/shared.js'], ['assets/Jobs.js']),
  chunk('assets/show.js', ['assets/shared.js']),
]
const HASHED = new Map(CHUNKS.map((c) => [c.fileName, nameAfterBytes(c.fileName, 'h'.repeat(8))]))

const PAGE = `<!DOCTYPE html>
<html>
  <head>
    <script>var first = 1</script>
    <script type="module" crossorigin src="/assets/index.js"></script>
    <link rel="modulepreload" crossorigin href="/assets/shared.js">
    <link rel="stylesheet" crossorigin href="/assets/index-AbCdEfGh.css">
  </head>
  <body><div id="root"></div></body>
</html>`

describe('nameAfterBytes', () => {
  it('puts the hash before the ending', () => {
    expect(nameAfterBytes('assets/Settings.js', 'a1B2c3D4')).toBe('assets/Settings-a1B2c3D4.js')
    expect(nameAfterBytes('assets/index.es.js', 'a1B2c3D4')).toBe('assets/index.es-a1B2c3D4.js')
  })
})

describe('scriptsReachedFrom', () => {
  it('follows imports and import() calls, through a ring, and sorts', () => {
    expect(scriptsReachedFrom(['assets/index.js'], CHUNKS)).toEqual(['assets/Bids.js', 'assets/Jobs.js', 'assets/index.js', 'assets/shared.js'])
  })

  it('reaches only what the page’s own scripts lead to', () => {
    expect(scriptsReachedFrom(['assets/show.js'], CHUNKS)).toEqual(['assets/shared.js', 'assets/show.js'])
  })

  it('leaves out a name the bundle does not hold', () => {
    expect(scriptsReachedFrom(['assets/gone.js'], CHUNKS)).toEqual([])
  })
})

describe('pageWithImportMap', () => {
  const built = pageWithImportMap(PAGE, HASHED, CHUNKS)!

  it('asks for each script by its hashed name and leaves a style sheet alone', () => {
    expect(built.html).toContain('<script type="module" crossorigin src="/assets/index-hhhhhhhh.js"></script>')
    expect(built.html).toContain('<link rel="modulepreload" crossorigin href="/assets/shared-hhhhhhhh.js">')
    expect(built.html).toContain('href="/assets/index-AbCdEfGh.css"')
    expect(built.html).not.toMatch(/(?:src|href)="\/assets\/(?:index|shared)\.js"/)
  })

  it('maps every script the page can reach from its plain name, and no other', () => {
    const json = /<script type="importmap">(.*?)<\/script>/.exec(built.html)![1]!
    expect(JSON.parse(json)).toEqual({
      imports: {
        '/assets/Bids.js': '/assets/Bids-hhhhhhhh.js',
        '/assets/Jobs.js': '/assets/Jobs-hhhhhhhh.js',
        '/assets/index.js': '/assets/index-hhhhhhhh.js',
        '/assets/shared.js': '/assets/shared-hhhhhhhh.js',
      },
    })
    expect(built.mapped).toBe(4)
  })

  it('stands the map before the first tag that loads a module, and after the page’s own first script', () => {
    const map = built.html.indexOf('<script type="importmap">')
    expect(map).toBeGreaterThan(built.html.indexOf('var first = 1'))
    expect(map).toBeLessThan(built.html.indexOf('<script type="module"'))
    expect(map).toBeLessThan(built.html.indexOf('<link rel="modulepreload"'))
  })

  it('puts the old browser’s notice in the page, once', () => {
    expect(built.html.split(noImportMapNotice()).length).toBe(2)
  })

  it('leaves a page that names no script of the bundle alone', () => {
    expect(pageWithImportMap('<html><body><script src="/assets/other.js"></script></body></html>', HASHED, CHUNKS)).toBeNull()
  })

  it('refuses a script that was reached and never renamed', () => {
    const missing = new Map(HASHED)
    missing.delete('assets/Jobs.js')
    expect(() => pageWithImportMap(PAGE, missing, CHUNKS)).toThrow(/Jobs\.js is reached from a page/)
  })
})

describe('the old browser’s notice', () => {
  it('is plain words', () => {
    expect(plainWordsFailures(NO_IMPORT_MAP_WORDS)).toEqual([])
  })

  it('writes the words into an empty #root and nowhere else', () => {
    const script = noImportMapNotice()
    expect(script).toContain(JSON.stringify(NO_IMPORT_MAP_WORDS))
    expect(script).toContain('r.childElementCount)return')
  })

  const run = (scriptElement: unknown, navigatorLike: Record<string, unknown>) => {
    const win: Record<string, unknown> = { HTMLScriptElement: scriptElement, addEventListener: () => undefined }
    new Function('window', 'navigator', noImportMapNotice().replace(/<\/?script>/g, ''))(win, navigatorLike)
    return win[NO_IMPORT_MAP_WORDS_KEY]
  }

  it('leaves its words for the page’s own guard in a browser with no import maps, and in no other', () => {
    // Safari 16.0 to 16.3 can be asked and says no. Safari 15 and Firefox before 94 cannot be asked.
    expect(run({ supports: (type: string) => type !== 'importmap' }, {})).toBe(NO_IMPORT_MAP_WORDS)
    expect(run({}, {})).toBe(NO_IMPORT_MAP_WORDS)
    // Safari 16.4 and later says yes. Chrome 89 to 95 cannot be asked and has them.
    expect(run({ supports: () => true }, {})).toBeUndefined()
    expect(run({}, { userAgentData: {} })).toBeUndefined()
  })
})

describe('preloadHelperThroughTheMap', () => {
  const HELPER = 'const scriptRel = "modulepreload";const assetsURL = function(dep) { return "/"+dep };const seen = {};'

  it('looks a plain name up in the page’s map', () => {
    const out = preloadHelperThroughTheMap(HELPER)
    expect(out).toContain('script[type="importmap"]')
    expect(out).toContain('return __plainNames[u] || u')
    expect(out).toContain('const seen = {};')
  })

  it('fails the build in words when Vite’s helper reads otherwise', () => {
    expect(() => preloadHelperThroughTheMap('const assetsURL = (dep) => base + dep')).toThrow(/preload helper no longer holds the line/)
  })

  it('the installed Vite’s helper still holds the line', () => {
    // The build is the only other place this is met, and only the deploy runs the build.
    const dir = join(process.cwd(), 'node_modules/vite/dist/node/chunks')
    const source = readFileSync(join(process.cwd(), 'node_modules/vite/dist/node/index.js'), 'utf8')
    const chunkFile = /from '\.\/chunks\/(dep-[A-Za-z0-9_-]+\.js)'/.exec(source)![1]!
    const vite = readFileSync(join(dir, chunkFile), 'utf8')
    expect(vite).toContain('`function(dep) { return ${JSON.stringify(config.base)}+dep }`')
    expect(vite).toContain('const preloadHelperId = "\\0vite/preload-helper.js"')
  })
})

describe('vite.config.ts', () => {
  it('builds under plain names through the plugin', () => {
    const config = readFileSync(join(process.cwd(), 'vite.config.ts'), 'utf8')
    expect(config).toContain('stableChunkNamesPlugin(),')
    expect(config).toContain("chunkFileNames: 'assets/[name].js'")
    expect(config).toContain('minifyInternalExports: false')
  })
})
