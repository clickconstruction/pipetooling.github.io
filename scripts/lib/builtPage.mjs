/**
 * What a built page must hold before it is deployed (punch list #480, step 2). Until this file the rules were shell
 * inside deploy.yml's "Verify build output" step, so they ran only after a merge and nothing tested them: on
 * 2026-12-02 a comment in index.html that named the page's source file tripped the last rule, and every deploy of
 * main failed for two hours. Here each rule is a row with its own words, and `builtPageRefusals` answers every rule
 * the page breaks, not the first alone.
 *
 * Plain JS with no imports: deploy.yml runs `scripts/check-built-page.mjs` on bare Node right after the build.
 */

/** The files GitHub Pages needs at the top of the built folder, each with why. */
export const BUILT_PAGE_FILES = [
  { name: '.nojekyll', words: '.nojekyll file is missing from dist directory' },
  { name: 'index.html', words: 'index.html is missing from dist directory' },
  {
    name: '404.html',
    words: '404.html is missing — vite copy-404 plugin should copy index.html for GitHub Pages SPA paths',
  },
]

/** A built page names its entry script by its hashed file under assets/. */
export const BUILT_ASSET_MARK = 'assets/index-'

/** The source file a built page must no longer name: the build rewrites the module tag to a hashed asset. */
export const SOURCE_FILE_MARK = 'main.tsx'

/**
 * Every rule the built page breaks, in the order the deploy's step checked them. An empty list is a page that may
 * be deployed.
 *
 * @param {{ files: Iterable<string>, indexHtml: string | null }} page  `files` are the names at the top of the built
 *   folder; `indexHtml` is the text of its index.html, or null when there is none.
 * @returns {{ code: string, words: string }[]}
 */
export function builtPageRefusals(page) {
  const files = new Set(page.files)
  const refusals = []
  for (const file of BUILT_PAGE_FILES) {
    if (!files.has(file.name)) refusals.push({ code: `missing:${file.name}`, words: file.words })
  }
  const html = files.has('index.html') ? page.indexHtml : null
  if (typeof html === 'string') {
    if (!html.includes(BUILT_ASSET_MARK)) {
      refusals.push({ code: 'no-built-asset', words: 'index.html does not reference built assets correctly' })
    }
    if (html.includes(SOURCE_FILE_MARK)) {
      refusals.push({ code: 'names-source-file', words: 'index.html still references source file main.tsx' })
    }
  }
  return refusals
}

/**
 * The lines the script prints for a list of refusals. On a GitHub runner each is an `::error::` line, which the run
 * draws as an annotation; anywhere else it is a plain line.
 *
 * @param {{ code: string, words: string }[]} refusals
 * @param {{ annotate?: boolean }} [opts]
 * @returns {string[]}
 */
export function builtPageReport(refusals, opts = {}) {
  if (refusals.length === 0) {
    return ['✓ Build output verified: .nojekyll present, index.html references built assets']
  }
  return refusals.map((r) => (opts.annotate ? `::error::${r.words}` : `✗ ${r.words}`))
}
