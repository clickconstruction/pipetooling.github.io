import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import ts from 'typescript'
// @ts-expect-error — scripts/typecheck-queued.mjs runs the kernel on bare Node, so it is plain JS with no types
import * as kernel from '../../scripts/lib/typecheckParts.mjs'
// @ts-expect-error — scripts/ci-near-tests.mjs runs this kernel on bare Node too
import * as nearKernel from '../../scripts/lib/nearTests.mjs'

/**
 * scripts/lib/typecheckParts.mjs names the five programs `npm run typecheck` checks `src` in (punch list
 * #434): the lowest project and the middle one over it, which write their declarations, and the three that read
 * them. These hold that no file under `src` falls outside the five, that each part checks under the whole
 * program's own options, that each project is read by everything after it and nothing reads the list of edge
 * kernels as a config, the words and the exit code, and the wiring of the wrapper, the build and the two
 * workflows' cache key.
 */
type Part = { name: string; config: string; what: string; declarations?: boolean; homes?: string }
type Result = { part: Part; code: number }
const k = kernel as {
  PARTS: Part[]
  BUILD_PART: Part
  buildRuns: (extra?: string[]) => { part: Part; args: string[]; dropBuildInfo: boolean }[]
  buildStopWords: (o: { part: Part; code: number; left: number }) => string | null
  partWords: (o: { index: number; part: Part; total?: number }) => string
  worstExit: (codes: number[]) => number
  stoppedByHand: (code: number) => boolean
  leavesNothingToRead: (r: Result) => boolean
  stopsTheRest: (r: Result) => boolean
  listHintWords: (r: Result) => string | null
  outcomeWords: (results: Result[], total?: number) => string
}

const repo = join(__dirname, '..', '..')
const read = (...parts: string[]) => readFileSync(join(repo, ...parts), 'utf8')

/** A tsconfig at the repo root as tsc itself reads it: its root files (repo-relative), its options and what it references. */
function parsed(config: string) {
  const file = join(repo, config)
  const raw = ts.readConfigFile(file, ts.sys.readFile)
  expect(raw.error, `${config} reads`).toBeUndefined()
  const out = ts.parseJsonConfigFileContent(raw.config, ts.sys, repo, undefined, file)
  expect(out.errors.map((e) => ts.flattenDiagnosticMessageText(e.messageText, '\n')), `${config} parses`).toEqual([])
  return {
    files: out.fileNames.map((f) => relative(repo, f)),
    options: out.options,
    extendsFrom: (raw.config as { extends?: string | string[] }).extends,
    references: (out.projectReferences ?? []).map((r) => relative(repo, r.path)),
  }
}

const isTest = (f: string) => /\.test\.tsx?$/.test(f)
const LOWEST_FOLDERS = ['src/lib/', 'src/utils/', 'src/types/', 'src/constants/']
const inLowestFolders = (f: string) => LOWEST_FOLDERS.some((d) => f.startsWith(d))
const KERNELS = 'supabase/functions/'
/** The generated list the lowest project takes its edge kernels from, and the config that reads it. */
const KERNEL_LIST = 'scripts/lowest-kernels.json'
const whole = parsed('tsconfig.json')
const parts = k.PARTS.map((part) => ({ part, ...parsed(part.config) }))
type Parsed = (typeof parts)[number]
const [lowest, middle, app, testsLib, testsRest] = parts as [Parsed, Parsed, Parsed, Parsed, Parsed]
const readers = [app, testsLib, testsRest]
const MIDDLE_FOLDERS = ['src/components/', 'src/hooks/', 'src/contexts/']
const inMiddleFolders = (f: string) => MIDDLE_FOLDERS.some((d) => f.startsWith(d))

describe('typecheckParts: the five programs cover src', () => {
  it('there are five, in the order they run: the two projects that write declarations, lowest first, then the three that read them; the build checks the app', () => {
    expect(k.PARTS.map((p) => p.name)).toEqual(['lowest', 'middle', 'app', 'tests-lib', 'tests-rest'])
    expect(k.PARTS.map((p) => p.config)).toEqual(['tsconfig.lowest.json', 'tsconfig.middle.json', 'tsconfig.app.json', 'tsconfig.tests-lib.json', 'tsconfig.tests-rest.json'])
    expect(k.PARTS.map((p) => p.declarations === true)).toEqual([true, true, false, false, false])
    // A project that writes declarations says where a file it may read lives; the three name none.
    expect(k.PARTS.map((p) => typeof p.homes === 'string')).toEqual([true, true, false, false, false])
    expect(k.BUILD_PART).toBe(k.PARTS[2])
    expect(k.BUILD_PART.name).toBe('app')
  })

  it("every file the whole program checks is a root file of at least one part, and no part names a file under src the whole program does not", () => {
    expect(whole.files.length).toBeGreaterThan(10000)
    const union = new Set(parts.flatMap((p) => p.files))
    expect(whole.files.filter((f) => !union.has(f))).toEqual([])
    const all = new Set(whole.files)
    // The lowest project alone names files outside src: the edge kernels its folders import.
    expect([...union].filter((f) => !all.has(f) && !f.startsWith(KERNELS))).toEqual([])
    for (const p of readers) expect(p.files.filter((f) => !all.has(f)), p.part.config).toEqual([])
  })

  it('the app part holds every file that is not a test and no test; each test is in exactly one test part', () => {
    expect(app.files.filter(isTest)).toEqual([])
    expect(new Set(app.files)).toEqual(new Set(whole.files.filter((f) => !isTest(f))))
    const lib = new Set(testsLib.files.filter(isTest))
    const rest = new Set(testsRest.files.filter(isTest))
    expect([...lib].filter((f) => !f.startsWith('src/lib/'))).toEqual([])
    expect([...rest].filter((f) => f.startsWith('src/lib/'))).toEqual([])
    expect([...lib].filter((f) => rest.has(f))).toEqual([])
    expect(lib.size + rest.size).toBe(whole.files.filter(isTest).length)
  })

  it('a test part names tests and declaration files alone, so what else it checks is what its tests import', () => {
    for (const p of [testsLib, testsRest]) {
      expect(p.files.filter((f) => !isTest(f) && !f.endsWith('.d.ts')), p.part.config).toEqual([])
      // Every declaration file under src rides with each test part: a test may lean on an ambient name.
      expect(p.files.filter((f) => f.endsWith('.d.ts')).sort(), p.part.config).toEqual(whole.files.filter((f) => f.endsWith('.d.ts')).sort())
    }
  })

  it('an ambient declaration lives in a declaration file, never inside a module one part might not load', () => {
    // `declare global` inside src/lib/lens/seal.ts was known to the whole program and missing from the
    // tests-outside-lib part, which read `window.__lens` in two files that do not import the seal (2026-11-24).
    const ambient = /^\s*declare\s+(global\b|module\s+['"])/m
    const inModules = whole.files.filter((f) => !f.endsWith('.d.ts')).filter((f) => {
      const text = read(f)
      return text.includes('declare') && ambient.test(text)
    })
    expect(inModules).toEqual([])
    // It reads every file under src once: five seconds on a dev Mac, so it has its own limit.
  }, 120_000)

  it("each part extends tsconfig.json and checks under its options, with a build-info file of its own", () => {
    // What a project sets to write declarations and nothing else. Every other option is the whole program's.
    const emits = { composite: true, noEmit: false, declaration: true, emitDeclarationOnly: true }
    const same = (o: ts.CompilerOptions) => {
      const { tsBuildInfoFile: _info, configFilePath: _path, composite: _c, noEmit: _n, declaration: _d, emitDeclarationOnly: _e, outDir: _o, ...rest } = o
      return rest
    }
    const infos = parts.map((p) => relative(repo, String(p.options.tsBuildInfoFile)))
    for (const p of parts) expect(same(p.options), p.part.config).toEqual(same(whole.options))
    for (const p of readers) {
      expect(p.extendsFrom, p.part.config).toBe('./tsconfig.json')
      expect(p.options.noEmit, p.part.config).toBe(true)
      expect(p.options.composite, p.part.config).toBeUndefined()
      expect(p.options.outDir, p.part.config).toBeUndefined()
    }
    for (const project of [lowest, middle]) for (const [name, value] of Object.entries(emits)) expect(project.options[name], `${project.part.config} ${name}`).toBe(value)
    // Inside .cache, which both workflows save and restore whole: the declarations ride with the build info that names them.
    expect(relative(repo, String(lowest.options.outDir))).toBe('.cache/typecheck/lowest')
    expect(relative(repo, String(middle.options.outDir))).toBe('.cache/typecheck/middle')
    expect(infos).toEqual([
      '.cache/typecheck/lowest.tsbuildinfo',
      '.cache/typecheck/middle.tsbuildinfo',
      '.cache/typecheck/app.tsbuildinfo',
      '.cache/typecheck/tests-lib.tsbuildinfo',
      '.cache/typecheck/tests-rest.tsbuildinfo',
    ])
    expect(infos).not.toContain(relative(repo, String(whole.options.tsBuildInfoFile)))
  })
})

describe('typecheckParts: the lowest project and who reads it', () => {
  it('it holds every file of the four lowest folders that is not a test, every declaration file under src, and edge kernels', () => {
    const fromSrc = lowest.files.filter((f) => !f.startsWith(KERNELS))
    expect(fromSrc.filter(isTest)).toEqual([])
    expect(fromSrc.filter((f) => !inLowestFolders(f) && !f.endsWith('.d.ts'))).toEqual([])
    expect(new Set(fromSrc)).toEqual(new Set(whole.files.filter((f) => !isTest(f) && (inLowestFolders(f) || f.endsWith('.d.ts')))))
    expect(lowest.files.filter((f) => f.startsWith(KERNELS)).length).toBeGreaterThan(300)
  })

  it('each of the three names both projects in references, lowest first; the middle names the lowest; the lowest names nothing', () => {
    for (const p of readers) expect(p.references, p.part.config).toEqual(['tsconfig.lowest.json', 'tsconfig.middle.json'])
    expect(middle.references).toEqual(['tsconfig.lowest.json'])
    expect(lowest.references).toEqual([])
    // The whole program is for editors and reads source: a reference there would have an editor ask for built declarations.
    expect(whole.references).toEqual([])
  })

  it('its edge kernels come from one generated list, sorted, each once, each under supabase/functions', () => {
    expect(lowest.extendsFrom).toEqual(['./tsconfig.json', `./${KERNEL_LIST}`])
    const own = JSON.parse(read('tsconfig.lowest.json')) as { files?: string[] }
    expect(own.files, 'the config names no file itself').toBeUndefined()
    const list = JSON.parse(read(KERNEL_LIST)) as { files: string[] }
    expect(Object.keys(list)).toEqual(['files'])
    expect(list.files.filter((f) => !f.startsWith(`../${KERNELS}`))).toEqual([])
    expect(list.files).toEqual([...list.files].sort())
    expect(new Set(list.files).size).toBe(list.files.length)
    // Not that each file exists, nor that the list is current: the type check writes it before tsc reads it
    // (scripts/lib/lowestKernels.mjs), so a list one kernel behind must turn no pull request red, here either.
    // What tsc reads through `extends` is that list and no other file outside src.
    expect(lowest.files.filter((f) => f.startsWith(KERNELS)).sort()).toEqual(list.files.map((f) => f.slice(3)))
  })

  it('the list is no tsconfig to CI: a kernel added to it starts no fresh cache and brings no whole suite', () => {
    // A tsconfig in the caches' key sends every run through a cold typecheck when it changes, and a root
    // tsconfig*.json brings the whole suite back to a pull request's own run. A kernel joins the list a few
    // times a week. tsc compares each file's hash with the restored build info, so a root file more or less
    // needs no fresh cache, as a new file under src needs none.
    const near = nearKernel as { wholeSuiteReason: (files: string[]) => string | null }
    expect(near.wholeSuiteReason([KERNEL_LIST])).toBeNull()
    expect(near.wholeSuiteReason(['tsconfig.lowest.json'])).not.toBeNull()
    for (const file of ['ci.yml', 'warm-caches.yml']) {
      const hashed = read('.github', 'workflows', file)
        .split('\n')
        .filter((l) => l.includes('hashFiles('))
      expect(hashed.filter((l) => l.includes('lowest-kernels')), file).toEqual([])
    }
  })
})

describe('typecheckParts: the middle project', () => {
  it('it holds every file of the components, the hooks and the contexts that is not a test, every declaration file under src, and nothing else', () => {
    expect(middle.files.filter(isTest)).toEqual([])
    expect(middle.files.filter((f) => !inMiddleFolders(f) && !f.endsWith('.d.ts'))).toEqual([])
    expect(new Set(middle.files)).toEqual(new Set(whole.files.filter((f) => !isTest(f) && (inMiddleFolders(f) || f.endsWith('.d.ts')))))
    expect(middle.files.length).toBeGreaterThan(3000)
    // It names no edge kernel itself: those it imports are the lowest project's files, by the one generated list.
    expect(middle.extendsFrom).toBe('./tsconfig.json')
    expect((JSON.parse(read('tsconfig.middle.json')) as { files?: string[] }).files).toBeUndefined()
  })

  it('the two projects share no source file, so each file under them is checked once', () => {
    const low = new Set(lowest.files.filter((f) => !f.endsWith('.d.ts')))
    expect(middle.files.filter((f) => low.has(f))).toEqual([])
  })

  it('the layering check holds its folders under the pages, the tests’ helpers and the files straight under src', () => {
    const layers = read('scripts', 'lib', 'layers.mjs')
    expect(layers).toContain("{ name: 'hooks', from: ['src/hooks/'], above: ['src/components/', 'src/pages/', 'src/test/'] },")
    expect(layers).toContain("{ name: 'components', from: ['src/components/', 'src/contexts/'], above: ['src/pages/', 'src/test/'] },")
  })
})

describe('typecheckParts: the words and the exit code', () => {
  const [low, mid, a, b, c] = k.PARTS as [Part, Part, Part, Part, Part]

  it('names the part before it runs', () => {
    expect(k.partWords({ index: 0, part: low })).toBe(
      'typecheck: part 1 of 5, src/lib, utils, types and constants with the edge kernels they read, written out as declarations (tsconfig.lowest.json).',
    )
    expect(k.partWords({ index: 1, part: mid })).toBe('typecheck: part 2 of 5, src/components, hooks and contexts, written out as declarations (tsconfig.middle.json).')
    expect(k.partWords({ index: 2, part: a })).toBe(
      'typecheck: part 3 of 5, the rest of src without its tests: the pages, the content and the files straight under src (tsconfig.app.json).',
    )
    expect(k.partWords({ index: 4, part: c })).toBe('typecheck: part 5 of 5, the tests outside src/lib and what they import (tsconfig.tests-rest.json).')
  })

  it("the exit code is the worst part's, and 0 only when every part is clean", () => {
    expect(k.worstExit([0, 0, 0])).toBe(0)
    expect(k.worstExit([0, 2, 0])).toBe(2)
    expect(k.worstExit([2, 134, 0])).toBe(134)
    expect(k.worstExit([0, 1, 2])).toBe(2)
    expect(k.worstExit([])).toBe(1)
    expect(k.worstExit([0, Number.NaN])).toBe(1)
  })

  it('only a Ctrl-C or a terminate stops the parts that follow; errors and a heap death do not', () => {
    expect(k.stoppedByHand(130)).toBe(true)
    expect(k.stoppedByHand(143)).toBe(true)
    for (const code of [0, 1, 2, 134, 137]) expect(k.stoppedByHand(code)).toBe(false)
  })

  it('the rest do not run when a project left a declaration unwritten; its type errors do not stop them', () => {
    for (const project of [low, mid]) {
      // tsc exits 0 when it wrote them all clean and 2 when it wrote them all beside type errors.
      for (const code of [0, 2]) {
        expect(k.leavesNothingToRead({ part: project, code }), `${project.name} ${code}`).toBe(false)
        expect(k.stopsTheRest({ part: project, code }), `${project.name} ${code}`).toBe(false)
      }
      // 1 is a declaration left out (an export no declaration can name) or none written, 134 a heap death, 137 a kill.
      for (const code of [1, 134, 137]) {
        expect(k.leavesNothingToRead({ part: project, code }), `${project.name} ${code}`).toBe(true)
        expect(k.stopsTheRest({ part: project, code }), `${project.name} ${code}`).toBe(true)
      }
    }
    // A part nobody reads never stops the next, whatever it answered.
    for (const part of [a, b, c]) for (const code of [0, 1, 2, 134, 137]) expect(k.stopsTheRest({ part, code }), `${part.name} ${code}`).toBe(false)
    for (const part of k.PARTS) for (const code of [130, 143]) expect(k.stopsTheRest({ part, code }), `${part.name} ${code}`).toBe(true)
  })

  it('errors in a project come with the one line that says what a TS6307 means once the list is written', () => {
    const words =
      'typecheck: if tsc named TS6307 above, a file of lowest imports a file its project does not hold and that is no edge kernel: give what it reads a home under src/lib, src/utils, src/types or src/constants.'
    expect(k.listHintWords({ part: low, code: 2 })).toBe(words)
    expect(k.listHintWords({ part: low, code: 1 })).toBe(words)
    expect(k.listHintWords({ part: mid, code: 2 })).toBe(
      'typecheck: if tsc named TS6307 above, a file of middle imports a file its project does not hold and that is no edge kernel: give what it reads a home under src/components, src/hooks or src/contexts, or lower, under src/lib, src/utils, src/types or src/constants.',
    )
    for (const project of [low, mid]) for (const code of [0, 130, 134]) expect(k.listHintWords({ part: project, code }), `${project.name} ${code}`).toBeNull()
    for (const part of [a, b, c]) expect(k.listHintWords({ part, code: 2 }), part.name).toBeNull()
  })

  it('the last line says which parts were clean, which had errors, which gave no verdict and how many never ran', () => {
    const ok = { part: low, code: 0 }
    const okMid = { part: mid, code: 0 }
    expect(k.outcomeWords([ok, okMid, { part: a, code: 0 }, { part: b, code: 0 }, { part: c, code: 0 }])).toBe('typecheck: all 5 parts are clean.')
    expect(k.outcomeWords([ok, okMid, { part: a, code: 0 }, { part: b, code: 2 }, { part: c, code: 0 }])).toBe('typecheck: 4 of 5 parts clean; with errors: tests-lib.')
    expect(k.outcomeWords([ok, okMid, { part: a, code: 134 }, { part: b, code: 0 }, { part: c, code: 2 }])).toBe(
      'typecheck: 3 of 5 parts clean; with errors: tests-rest; NO VERDICT: app (exit 134).',
    )
    expect(k.outcomeWords([ok, okMid, { part: a, code: 0 }, { part: b, code: 130 }])).toBe('typecheck: 3 of 5 parts clean; NO VERDICT: tests-lib (exit 130); not run: 1.')
    // The lowest project died of its heap, so nothing after it had its declarations to read.
    expect(k.outcomeWords([{ part: low, code: 134 }])).toBe('typecheck: 0 of 5 parts clean; NO VERDICT: lowest (exit 134); not run: 4.')
    // The middle project left a declaration unwritten, so the three did not run.
    expect(k.outcomeWords([ok, { part: mid, code: 1 }])).toBe('typecheck: 1 of 5 parts clean; with errors: middle; not run: 3.')
    expect(k.outcomeWords([{ part: low, code: 2 }, okMid, { part: a, code: 0 }, { part: b, code: 0 }, { part: c, code: 0 }])).toBe('typecheck: 4 of 5 parts clean; with errors: lowest.')
  })
})

describe('typecheckParts: the build runs', () => {
  it('builds each project by itself, lowest first, then the app part, so no one tsc holds two programs', () => {
    const runs = k.buildRuns()
    expect(runs.map((r) => r.part.name)).toEqual(['lowest', 'middle', 'app'])
    expect(runs.map((r) => r.args)).toEqual([
      ['-b', 'tsconfig.lowest.json'],
      ['-b', 'tsconfig.middle.json'],
      ['-b', 'tsconfig.app.json'],
    ])
    expect(runs.map((r) => r.dropBuildInfo)).toEqual([false, false, false])
    // The runs before the last are every project the app part reads as declarations, as it names them in `references`.
    expect(runs.slice(0, -1).map((r) => r.part.config)).toEqual(app.references)
    expect(runs[runs.length - 1]?.part).toBe(k.BUILD_PART)
  })

  it('passes extra arguments to each', () => {
    expect(k.buildRuns(['--verbose', '--pretty', 'false']).map((r) => r.args)).toEqual([
      ['-b', 'tsconfig.lowest.json', '--verbose', '--pretty', 'false'],
      ['-b', 'tsconfig.middle.json', '--verbose', '--pretty', 'false'],
      ['-b', 'tsconfig.app.json', '--verbose', '--pretty', 'false'],
    ])
  })

  it('--force goes to the first run alone: in a later one it would build the projects before it again in the same process', () => {
    for (const flag of ['--force', '-f']) {
      const runs = k.buildRuns(['--verbose', flag])
      expect(runs.map((r) => r.args)).toEqual([
        ['-b', 'tsconfig.lowest.json', '--verbose', flag],
        ['-b', 'tsconfig.middle.json', '--verbose'],
        ['-b', 'tsconfig.app.json', '--verbose'],
      ])
      // Each later run is forced by its own build info removed.
      expect(runs.map((r) => r.dropBuildInfo)).toEqual([false, true, true])
    }
  })

  it('says so when a run that did not end clean stops the one after it, and nothing after the last', () => {
    const [low, , a] = k.PARTS as [Part, Part, Part]
    expect(k.buildStopWords({ part: low, code: 1, left: 1 })).toBe('build: lowest (tsconfig.lowest.json) did not end clean (exit 1), so the run after it did not start.')
    expect(k.buildStopWords({ part: low, code: 134, left: 2 })).toBe('build: lowest (tsconfig.lowest.json) did not end clean (exit 134), so the 2 runs after it did not start.')
    expect(k.buildStopWords({ part: low, code: 0, left: 1 })).toBeNull()
    expect(k.buildStopWords({ part: a, code: 1, left: 0 })).toBeNull()
  })
})

describe('typecheckParts: the wiring', () => {
  it('the wrapper runs every part through the one runner and keeps going past a part that fails', () => {
    const wrapper = read('scripts', 'typecheck-queued.mjs')
    expect(wrapper).toContain('for (const [index, part] of PARTS.entries())')
    // The list of edge kernels is written inside the lock and before the first tsc reads it.
    const keep = wrapper.indexOf("keepKernelListCurrent({ root: ROOT, who: 'typecheck' })")
    expect(keep).toBeGreaterThan(wrapper.indexOf('async function runParts()'))
    expect(keep).toBeLessThan(wrapper.indexOf('for (const [index, part] of PARTS.entries())'))
    expect(wrapper).toContain("runTscUnderHeap('typecheck', ['-p', part.config, ...process.argv.slice(2)], { label: part.name })")
    expect(wrapper).toContain('if (stopsTheRest({ part, code })) break')
    expect(wrapper).toContain('const hint = listHintWords({ part, code })')
    expect(wrapper).toContain('return worstExit(results.map((r) => r.code))')
    // The whole program's config is for editors: the check never runs it.
    expect(wrapper).not.toMatch(/'-p', 'tsconfig\.json'/)
  })

  it('the build runs tsc twice, a process each: the lowest project, then the app part, each in build mode', () => {
    const build = read('scripts', 'tsc-build.mjs')
    expect(build).toContain('const runs = buildRuns(process.argv.slice(2))')
    const run = build.indexOf("const code = await runTsc('build', run.args, { label: run.part.name })")
    expect(run).toBeGreaterThan(-1)
    // One at a time: the second tsc starts after the first has exited, and not at all after one that did not end clean.
    expect(build).toContain('for (const [index, run] of runs.entries())')
    expect(build.indexOf('if (code !== 0) {')).toBeGreaterThan(run)
    expect(build.indexOf('return code')).toBeGreaterThan(build.indexOf('if (code !== 0) {'))
    // --force for the app is its build info removed, before its tsc starts.
    const drop = build.indexOf('if (run.dropBuildInfo) dropBuildInfo(run.part.config)')
    expect(drop).toBeGreaterThan(-1)
    expect(drop).toBeLessThan(run)
    // The deploy writes the list too, before its first tsc: a list behind on main must not stop the deploy.
    const keep = build.indexOf("keepKernelListCurrent({ root: ROOT, who: 'build' })")
    expect(keep).toBeGreaterThan(-1)
    expect(keep).toBeLessThan(run)
  })

  it('CI warns when the committed list is behind, before the typecheck, and never fails on it', () => {
    const scripts = (JSON.parse(read('package.json')) as { scripts: Record<string, string> }).scripts
    expect(scripts['gen:lowest-project']).toBe('node scripts/gen-lowest-project.mjs')
    expect(scripts['check:lowest-project']).toBe('node scripts/gen-lowest-project.mjs --check')
    const ci = read('.github', 'workflows', 'ci.yml')
    const check = ci.indexOf('run: npm run check:lowest-project || echo "::warning ')
    expect(check, 'the step warns and passes').toBeGreaterThan(-1)
    expect(ci.split('\n').filter((l) => l.includes('check:lowest-project') && l.includes('run:'))).toHaveLength(1)
    expect(check).toBeLessThan(ci.indexOf('run: npm run typecheck\n'))
    expect(check).toBeGreaterThan(ci.indexOf('run: npm ci'))
  })

  it("both workflows' cache key carries every part's config, so a changed include list starts a fresh cache", () => {
    for (const file of ['ci.yml', 'warm-caches.yml']) {
      const keys = read('.github', 'workflows', file)
        .split('\n')
        .filter((l) => l.includes('checks-cache-') && l.includes('hashFiles('))
      expect(keys.length, `${file} has cache keys`).toBeGreaterThanOrEqual(2)
      for (const line of keys) for (const config of ['tsconfig.json', ...k.PARTS.map((p) => p.config)]) expect(line, `${file}: ${config}`).toContain(`'${config}'`)
    }
  })
})
