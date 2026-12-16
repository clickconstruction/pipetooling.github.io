import { describe, expect, it } from 'vitest'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
// @ts-expect-error — deploy.yml runs the kernel on bare Node right after the build, so it is plain JS with no types
import * as kernel from '../../scripts/lib/builtPage.mjs'

/**
 * scripts/lib/builtPage.mjs holds what a built page must pass before it is deployed (punch list #480, step 2).
 * These pin each refusal on a made-up page, the script's exit on a made-up folder, that deploy.yml runs the
 * script and no copy of the rules, and that ci.yml builds the page and runs the script in the merge queue (step 3).
 */
type Refusal = { code: string; words: string }
const k = kernel as {
  BUILT_PAGE_FILES: { name: string; words: string }[]
  BUILT_ASSET_MARK: string
  SOURCE_FILE_MARK: string
  builtPageRefusals: (page: { files: Iterable<string>; indexHtml: string | null }) => Refusal[]
  builtPageReport: (refusals: Refusal[], opts?: { annotate?: boolean }) => string[]
}
const ROOT = join(__dirname, '..', '..')
const SCRIPT = join(ROOT, 'scripts', 'check-built-page.mjs')

const GOOD_HTML = '<!doctype html><html><head><script type="module" crossorigin src="/assets/index-Ab12Cd34.js"></script></head><body><div id="root"></div></body></html>'
const GOOD_FILES = ['.nojekyll', '404.html', 'assets', 'index.html', 'sw.js']
const codes = (page: { files: Iterable<string>; indexHtml: string | null }) => k.builtPageRefusals(page).map((r) => r.code)

describe('builtPageRefusals', () => {
  it('passes a page with its three files, a built asset and no source file named', () => {
    expect(k.builtPageRefusals({ files: GOOD_FILES, indexHtml: GOOD_HTML })).toEqual([])
  })

  it('refuses a folder with no .nojekyll', () => {
    expect(codes({ files: GOOD_FILES.filter((f) => f !== '.nojekyll'), indexHtml: GOOD_HTML })).toEqual(['missing:.nojekyll'])
  })

  it('refuses a folder with no index.html, and reads no page there', () => {
    expect(codes({ files: GOOD_FILES.filter((f) => f !== 'index.html'), indexHtml: null })).toEqual(['missing:index.html'])
    // Text handed over for a file that is not there is not read: the missing file is the one reason.
    expect(codes({ files: GOOD_FILES.filter((f) => f !== 'index.html'), indexHtml: 'src/main.tsx' })).toEqual(['missing:index.html'])
  })

  it('refuses a folder with no 404.html', () => {
    expect(codes({ files: GOOD_FILES.filter((f) => f !== '404.html'), indexHtml: GOOD_HTML })).toEqual(['missing:404.html'])
  })

  it('refuses a page that names no built asset', () => {
    const html = GOOD_HTML.replace('/assets/index-Ab12Cd34.js', '/app.js')
    expect(codes({ files: GOOD_FILES, indexHtml: html })).toEqual(['no-built-asset'])
  })

  it('refuses a page that still names its source file, in a tag or in a comment', () => {
    const tag = GOOD_HTML.replace('</head>', '<script type="module" src="/src/main.tsx"></script></head>')
    expect(codes({ files: GOOD_FILES, indexHtml: tag })).toEqual(['names-source-file'])
    // The night of 2026-12-02: the words sat in a comment, and the build keeps a comment.
    const comment = GOOD_HTML.replace('</head>', '<!-- when src/main.tsx does not come --></head>')
    expect(codes({ files: GOOD_FILES, indexHtml: comment })).toEqual(['names-source-file'])
  })

  it('answers every rule a page breaks, in the order the deploy checked them', () => {
    expect(codes({ files: [], indexHtml: null })).toEqual(['missing:.nojekyll', 'missing:index.html', 'missing:404.html'])
    expect(codes({ files: ['index.html'], indexHtml: '<script type="module" src="/src/main.tsx"></script>' })).toEqual([
      'missing:.nojekyll',
      'missing:404.html',
      'no-built-asset',
      'names-source-file',
    ])
  })

  it('gives every refusal words of its own', () => {
    const all = [
      ...k.builtPageRefusals({ files: [], indexHtml: null }),
      ...k.builtPageRefusals({ files: GOOD_FILES, indexHtml: 'src/main.tsx' }),
    ]
    expect(all).toHaveLength(5)
    expect(new Set(all.map((r) => r.words)).size).toBe(5)
    for (const r of all) expect(r.words.length).toBeGreaterThan(20)
  })
})

describe('builtPageReport', () => {
  it('says the page is verified when nothing is refused', () => {
    expect(k.builtPageReport([])).toEqual(['✓ Build output verified: .nojekyll present, index.html references built assets'])
  })

  it('writes a refusal as an error line on a runner and a plain line anywhere else', () => {
    const refusals = k.builtPageRefusals({ files: GOOD_FILES, indexHtml: 'nothing built' })
    expect(k.builtPageReport(refusals, { annotate: true })).toEqual(['::error::index.html does not reference built assets correctly'])
    expect(k.builtPageReport(refusals)).toEqual(['✗ index.html does not reference built assets correctly'])
  })
})

describe('scripts/check-built-page.mjs', () => {
  const run = (dir: string, env: Record<string, string> = {}) => {
    try {
      const out = execFileSync(process.execPath, [SCRIPT, dir], { encoding: 'utf8', env: { ...process.env, GITHUB_ACTIONS: '', ...env } })
      return { code: 0, out }
    } catch (e) {
      const err = e as { status: number; stdout: string }
      return { code: err.status, out: err.stdout }
    }
  }
  const folder = (files: Record<string, string>) => {
    const dir = mkdtempSync(join(tmpdir(), 'built-page-'))
    for (const [name, text] of Object.entries(files)) {
      mkdirSync(join(dir, name, '..'), { recursive: true })
      writeFileSync(join(dir, name), text)
    }
    return dir
  }

  it('passes a made-up built folder and prints its page', () => {
    const dir = folder({ '.nojekyll': '', 'index.html': GOOD_HTML, '404.html': GOOD_HTML })
    try {
      const r = run(dir)
      expect(r.code).toBe(0)
      expect(r.out).toContain('At its top: .nojekyll  404.html  index.html')
      expect(r.out).toContain(GOOD_HTML)
      expect(r.out).toContain('✓ Build output verified')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('fails a folder whose page names its source file, with an error line on a runner', () => {
    const html = GOOD_HTML.replace('</head>', '<!-- src/main.tsx --></head>')
    const dir = folder({ '.nojekyll': '', 'index.html': html, '404.html': html })
    try {
      const r = run(dir, { GITHUB_ACTIONS: 'true' })
      expect(r.code).toBe(1)
      expect(r.out).toContain('::error::index.html still references source file main.tsx')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('fails a folder that is not there, naming each missing file', () => {
    const r = run(join(tmpdir(), 'built-page-never-made'))
    expect(r.code).toBe(1)
    expect(r.out).toContain('The folder is missing or empty.')
    for (const file of k.BUILT_PAGE_FILES) expect(r.out).toContain(file.words)
  })
})

describe('deploy.yml', () => {
  const deploy = readFileSync(join(ROOT, '.github', 'workflows', 'deploy.yml'), 'utf8')

  it('runs the script after the build, on the folder it uploads', () => {
    const build = deploy.indexOf('run: npm run build')
    const verify = deploy.indexOf('run: node scripts/check-built-page.mjs dist')
    const upload = deploy.indexOf("path: './dist'")
    expect(build).toBeGreaterThan(-1)
    expect(verify).toBeGreaterThan(build)
    expect(upload).toBeGreaterThan(verify)
  })

  it('keeps no copy of the rules in shell', () => {
    expect(deploy).not.toContain('grep -q "main.tsx"')
    expect(deploy).not.toContain('dist/.nojekyll')
  })
})

describe('ci.yml', () => {
  const ci = readFileSync(join(ROOT, '.github', 'workflows', 'ci.yml'), 'utf8')
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { scripts: Record<string, string> }
  const from = ci.indexOf('\n  build:\n')
  const to = ci.indexOf('\n  checks:\n')
  const job = ci.slice(from, to)

  it('has a build job before the gate, in the merge queue alone', () => {
    expect(from).toBeGreaterThan(-1)
    expect(to).toBeGreaterThan(from)
    expect(job).toContain("\n    if: github.event_name == 'merge_group'\n")
  })

  it('builds with the vite command of package.json, the half of `npm run build` after the typecheck', () => {
    const [typecheck, vite] = (pkg.scripts.build ?? '').split(' && ')
    expect(typecheck).toBe('node scripts/tsc-build.mjs')
    expect(vite).toContain('vite.js build')
    expect(job).toContain(`\n        run: ${vite}\n`)
  })

  it('checks the built page with the deploy\'s own script, after the build', () => {
    const build = job.indexOf('vite.js build')
    const check = job.indexOf('\n        run: node scripts/check-built-page.mjs dist\n')
    expect(check).toBeGreaterThan(build)
  })

  it('lets the gate take a skipped build on a pull request and nowhere else', () => {
    const gate = ci.slice(to)
    expect(gate).toContain('needs: [static, test, build]')
    expect(gate).toContain("(needs.build.result == 'success' || (github.event_name == 'pull_request' && needs.build.result == 'skipped'))")
    // The one mention of a skipped leg: no other leg may pass by being skipped.
    expect(gate.split("== 'skipped'")).toHaveLength(2)
  })
})
