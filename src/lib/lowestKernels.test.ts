import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
// @ts-expect-error — scripts/typecheck-queued.mjs and scripts/tsc-build.mjs run the kernel on bare Node, so it is plain JS with no types
import * as kernel from '../../scripts/lib/lowestKernels.mjs'

/**
 * scripts/lib/lowestKernels.mjs writes the lowest project's list of edge kernels (punch list #434, step 4a).
 * These run it on a small tree of their own in the OS temp folder, never on the repo's: the repo's list may be
 * one kernel behind on any day, and that must turn nothing red.
 */
type Result = { files: string[]; next: string; behind: boolean; added: string[]; gone: string[] }
const k = kernel as {
  KERNEL_LIST: string
  READER_CONFIGS: string[]
  readLowestKernels: (root: string) => Result
  writeLowestKernels: (root: string) => Result
  kernelListWords: (o: { who: string; behind: boolean; added: number; gone: number }) => string | null
  keepKernelListCurrent: (o: { root: string; who: string; log?: (line: string) => void }) => Result | null
}

let root = ''
const put = (path: string, text: string) => {
  mkdirSync(dirname(join(root, path)), { recursive: true })
  writeFileSync(join(root, path), text)
}
const list = () => readFileSync(join(root, k.KERNEL_LIST), 'utf8')
const asList = (...files: string[]) => `${JSON.stringify({ files }, null, 2)}\n`

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'lowest-kernels-'))
  put('tsconfig.json', JSON.stringify({ compilerOptions: { target: 'ES2020', module: 'ESNext', moduleResolution: 'bundler', strict: true, noEmit: true, skipLibCheck: true } }))
  put(
    'tsconfig.lowest.json',
    JSON.stringify({
      extends: ['./tsconfig.json', './scripts/lowest-kernels.json'],
      compilerOptions: { composite: true, noEmit: false, declaration: true, emitDeclarationOnly: true, outDir: '.cache/lowest' },
      include: ['src/lib'],
      exclude: ['src/**/*.test.ts'],
    }),
  )
  put('src/lib/a.ts', "import { k } from '../../supabase/functions/_shared/k'\nexport const a = k\n")
  put('src/lib/a.test.ts', "import { other } from '../../supabase/functions/_shared/onlyTests'\nexport const t = other\n")
  put('supabase/functions/_shared/k.ts', "import { j } from './j'\nexport const k = j\n")
  put('supabase/functions/_shared/j.ts', 'export const j = 1\n')
  put('supabase/functions/_shared/onlyTests.ts', 'export const other = 2\n')
  put('supabase/functions/some-function/index.ts', 'export const deno = 3\n')
  put(k.KERNEL_LIST, asList('../supabase/functions/_shared/gone.ts'))
})

afterEach(() => {
  rmSync(root, { recursive: true, force: true })
})

describe('lowestKernels: the list as it should be', () => {
  it('names what the lowest folders import, followed all the way down, and nothing their tests or Deno alone read', () => {
    const result = k.readLowestKernels(root)
    expect(result.files).toEqual(['supabase/functions/_shared/j.ts', 'supabase/functions/_shared/k.ts'])
    expect(result.next).toBe(asList('../supabase/functions/_shared/j.ts', '../supabase/functions/_shared/k.ts'))
    expect(result.behind).toBe(true)
    expect(result.added).toEqual(['supabase/functions/_shared/j.ts', 'supabase/functions/_shared/k.ts'])
    expect(result.gone).toEqual(['supabase/functions/_shared/gone.ts'])
    // Reading writes nothing.
    expect(list()).toBe(asList('../supabase/functions/_shared/gone.ts'))
  })

  it('names the kernels a project above imports too, where there is one, and never that project’s own files or its tests’', () => {
    expect(k.READER_CONFIGS).toEqual(['tsconfig.middle.json'])
    // No project above in this tree yet: the list is the lowest folders' alone.
    expect(k.readLowestKernels(root).files).toEqual(['supabase/functions/_shared/j.ts', 'supabase/functions/_shared/k.ts'])
    put(
      'tsconfig.middle.json',
      JSON.stringify({
        extends: './tsconfig.json',
        compilerOptions: { composite: true, noEmit: false, declaration: true, emitDeclarationOnly: true, outDir: '.cache/middle' },
        include: ['src/components'],
        exclude: ['src/**/*.test.ts'],
        references: [{ path: './tsconfig.lowest.json' }],
      }),
    )
    put('src/components/c.ts', "import { a } from '../lib/a'\nimport { m } from '../../supabase/functions/_shared/onlyMiddle'\nexport const c = [a, m]\n")
    put('src/components/c.test.ts', "import { other } from '../../supabase/functions/_shared/onlyTests'\nexport const t = other\n")
    put('supabase/functions/_shared/onlyMiddle.ts', "import { deep } from './deep'\nexport const m = deep\n")
    put('supabase/functions/_shared/deep.ts', 'export const deep = 4\n')
    const result = k.readLowestKernels(root)
    expect(result.files).toEqual([
      'supabase/functions/_shared/deep.ts',
      'supabase/functions/_shared/j.ts',
      'supabase/functions/_shared/k.ts',
      'supabase/functions/_shared/onlyMiddle.ts',
    ])
    // A project above that cannot be read is said, not skipped: its kernels would go missing from the list.
    put('tsconfig.middle.json', '{ not json')
    expect(() => k.readLowestKernels(root)).toThrow(/tsconfig\.middle\.json/)
  })

  it('follows every way a file reads another, one file at a time, and nothing a string only mentions', () => {
    put(
      'tsconfig.json',
      JSON.stringify({
        compilerOptions: { target: 'ES2020', module: 'ESNext', moduleResolution: 'bundler', jsx: 'react-jsx', strict: true, noEmit: true, skipLibCheck: true, baseUrl: '.', paths: { '@/*': ['src/*'] } },
      }),
    )
    put(
      'src/lib/ways.tsx',
      [
        '/// <reference path="../../supabase/functions/_shared/byReference.d.ts" />',
        "export { again } from '../../supabase/functions/_shared/byExport'",
        "import aliased from '@/lib/aliased'",
        "import pkg from 'some-package'",
        "export type T = import('../../supabase/functions/_shared/byType').T",
        "export const later = () => import('../../supabase/functions/_shared/byCall')",
        "export const words = \"import('../../supabase/functions/_shared/onlyWords')\"",
        "export const drawn = <p>import x from '../../supabase/functions/_shared/onlyWords'</p>",
        'export const all = [aliased, pkg]',
        '',
      ].join('\n'),
    )
    put('src/lib/aliased.ts', "import { viaAlias } from '../../supabase/functions/_shared/viaAlias'\nexport default viaAlias\n")
    put('src/lib/adds.ts', "import './a'\ndeclare module '../../supabase/functions/_shared/addedTo' {\n  interface Added {\n    more: 1\n  }\n}\n")
    put('node_modules/some-package/package.json', JSON.stringify({ name: 'some-package', version: '1.0.0', types: 'index.d.ts' }))
    put('node_modules/some-package/index.d.ts', "import { inside } from '../../supabase/functions/_shared/onlyAPackage'\ndeclare const pkg: typeof inside\nexport default pkg\n")
    for (const name of ['byExport', 'byType', 'byCall', 'viaAlias', 'addedTo', 'onlyWords', 'onlyAPackage']) {
      put(`supabase/functions/_shared/${name}.ts`, 'export const again = 1\nexport type T = 1\nexport const viaAlias = 1\nexport const inside = 1\nexport interface Added {}\n')
    }
    put('supabase/functions/_shared/byReference.d.ts', 'declare const byReference: number\n')
    expect(k.readLowestKernels(root).files).toEqual([
      'supabase/functions/_shared/addedTo.ts',
      'supabase/functions/_shared/byCall.ts',
      'supabase/functions/_shared/byExport.ts',
      'supabase/functions/_shared/byReference.d.ts',
      'supabase/functions/_shared/byType.ts',
      'supabase/functions/_shared/j.ts',
      'supabase/functions/_shared/k.ts',
      'supabase/functions/_shared/viaAlias.ts',
    ])
  })

  it('writes the list when it is behind, and then reads it as current', () => {
    k.writeLowestKernels(root)
    expect(list()).toBe(asList('../supabase/functions/_shared/j.ts', '../supabase/functions/_shared/k.ts'))
    const again = k.readLowestKernels(root)
    expect(again).toMatchObject({ behind: false, added: [], gone: [] })
  })

  it('writes a missing list, and a list a conflict left in pieces, whole', () => {
    rmSync(join(root, k.KERNEL_LIST))
    expect(k.writeLowestKernels(root)).toMatchObject({ behind: true, gone: [] })
    expect(k.readLowestKernels(root).behind).toBe(false)
    put(k.KERNEL_LIST, '{\n<<<<<<< HEAD\n  "files": []\n=======\n')
    expect(k.writeLowestKernels(root)).toMatchObject({ behind: true, gone: [] })
    expect(k.readLowestKernels(root).behind).toBe(false)
  })

  it('a list with the right kernels in another shape is behind, with nothing added or taken off', () => {
    put(k.KERNEL_LIST, JSON.stringify({ files: ['../supabase/functions/_shared/j.ts', '../supabase/functions/_shared/k.ts'] }))
    expect(k.readLowestKernels(root)).toMatchObject({ behind: true, added: [], gone: [] })
  })

  it('refuses a config that names files itself or does not take the list through extends', () => {
    put('tsconfig.lowest.json', JSON.stringify({ extends: './tsconfig.json', include: ['src/lib'] }))
    expect(() => k.readLowestKernels(root)).toThrow(/must take its files from \.\/scripts\/lowest-kernels\.json through "extends"/)
    put('tsconfig.lowest.json', JSON.stringify({ extends: ['./tsconfig.json', './scripts/lowest-kernels.json'], include: ['src/lib'], files: ['x.ts'] }))
    expect(() => k.readLowestKernels(root)).toThrow(/name none itself/)
  })
})

describe('lowestKernels: what a run says', () => {
  it('says nothing when the list is current, and counts what moved when it is not', () => {
    expect(k.kernelListWords({ who: 'typecheck', behind: false, added: 0, gone: 0 })).toBeNull()
    const lead =
      'typecheck: scripts/lowest-kernels.json was behind what the lowest project’s folders and the middle project’s import, so it is written again before tsc reads it'
    expect(k.kernelListWords({ who: 'typecheck', behind: true, added: 1, gone: 0 })).toBe(`${lead}: 1 kernel added, 0 kernels taken off. Commit it with your change.`)
    expect(k.kernelListWords({ who: 'typecheck', behind: true, added: 2, gone: 1 })).toBe(`${lead}: 2 kernels added, 1 kernel taken off. Commit it with your change.`)
    expect(k.kernelListWords({ who: 'typecheck', behind: true, added: 0, gone: 0 })).toBe(
      `${lead}: the same kernels, written as the script writes them. Commit it with your change.`,
    )
  })

  it('a run writes the list and says so in one line; a list it cannot write is one line too, never a throw', () => {
    const lines: string[] = []
    const result = k.keepKernelListCurrent({ root, who: 'build', log: (line) => lines.push(line) })
    expect(result?.behind).toBe(true)
    expect(lines).toEqual([
      'build: scripts/lowest-kernels.json was behind what the lowest project’s folders and the middle project’s import, so it is written again before tsc reads it: 2 kernels added, 1 kernel taken off. Commit it with your change.',
    ])
    lines.length = 0
    k.keepKernelListCurrent({ root, who: 'build', log: (line) => lines.push(line) })
    expect(lines).toEqual([])
    put('tsconfig.lowest.json', '{ not json')
    expect(k.keepKernelListCurrent({ root, who: 'typecheck', log: (line) => lines.push(line) })).toBeNull()
    expect(lines).toHaveLength(1)
    expect(lines[0]).toMatch(/^typecheck: the lowest project's list of edge kernels could not be written, so tsc reads scripts\/lowest-kernels\.json as it stands: /)
  })
})
