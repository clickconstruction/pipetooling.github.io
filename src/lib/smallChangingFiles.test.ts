import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { GUIDE_FILES, guideFileFor, RELEASE_NOTES_PER_FILE, releaseNoteFileFor, smallFileFor } from './smallChangingFiles'

const ROOT = '/repo'

describe('smallFileFor', () => {
  it('puts a release note with the 200 of its number', () => {
    expect(smallFileFor(`${ROOT}/src/content/releaseNotes/v2.8995.ts`)).toBe('release-notes-8800')
    expect(smallFileFor(`${ROOT}/src/content/releaseNotes/v2.8800.ts`)).toBe('release-notes-8800')
    expect(smallFileFor(`${ROOT}/src/content/releaseNotes/v2.9007.ts`)).toBe('release-notes-9000')
    expect(smallFileFor(`${ROOT}/src/content/releaseNotes/v2.1898.ts`)).toBe('release-notes-1800')
    expect(releaseNoteFileFor(RELEASE_NOTES_PER_FILE - 1)).toBe('release-notes-0')
  })

  it('gives the old notes, and the list with its kernel, files of their own', () => {
    expect(smallFileFor(`${ROOT}/src/content/releaseNotesArchive.ts`)).toBe('release-notes-archive')
    expect(smallFileFor(`${ROOT}/src/content/releaseNotes.ts`)).toBe('release-notes')
    expect(smallFileFor(`${ROOT}/src/lib/releaseNotes.ts`)).toBe('release-notes')
  })

  it('deals a guide read as text to one of the guides’ files, the same one each time', () => {
    const file = smallFileFor(`${ROOT}/src/content/help/bill-a-customer-and-get-paid.md?raw`)
    expect(file).toMatch(/^guides-\d\d$/)
    expect(file).toBe(guideFileFor('bill-a-customer-and-get-paid'))
    expect(smallFileFor(`${ROOT}/src/content/help/bill-a-customer-and-get-paid.md?import&raw`)).toBe(file)
    expect(Number(file!.slice('guides-'.length))).toBeLessThan(GUIDE_FILES)
  })

  it('reads a Windows path the same way', () => {
    expect(smallFileFor('C:\\repo\\src\\content\\releaseNotes\\v2.8995.ts')).toBe('release-notes-8800')
  })

  it('gives the version a file of its own', () => {
    expect(smallFileFor('\0virtual:app-version')).toBe('app-version')
  })

  it('leaves everything else where the build puts it', () => {
    for (const id of [
      `${ROOT}/src/pages/Settings.tsx`,
      `${ROOT}/src/lib/helpGuideRegistry.ts`,
      `${ROOT}/src/lib/helpGuides.ts`,
      `${ROOT}/src/lib/appVersion.ts`,
      `${ROOT}/src/content/help/bill-a-customer-and-get-paid.md`,
      `${ROOT}/src/content/releaseNotes/README.md`,
      `${ROOT}/src/content/training/safety/course.md?raw`,
      `${ROOT}/node_modules/react/index.js`,
      '\0virtual:punch-list',
    ]) {
      expect(smallFileFor(id), id).toBeUndefined()
    }
  })
})

describe('the repo’s own notes and guides', () => {
  const root = process.cwd()
  const read = (file: string) => readFileSync(join(root, file), 'utf8')
  // An import that survives the build: not `import type`, and not a list of types alone.
  const runtimeImports = (source: string) =>
    [...source.matchAll(/^import\s+(?!type\b)(.+?)\s+from\s+'([^']+)'/gm)].filter((m) => !/^\{(\s*type\s+\w+\s*,?)+\}$/.test(m[1]!)).map((m) => m[2]!)

  it('every release note imports nothing at run time', () => {
    const dir = 'src/content/releaseNotes'
    const withImports = readdirSync(join(root, dir))
      .filter((file) => file.endsWith('.ts'))
      .filter((file) => runtimeImports(read(`${dir}/${file}`)).length > 0)
    expect(withImports, 'A release note that imports code would pull that code into its file of notes.').toEqual([])
  })

  it('the old notes and the notes’ kernel import nothing at run time', () => {
    expect(runtimeImports(read('src/content/releaseNotesArchive.ts'))).toEqual([])
    expect(runtimeImports(read('src/lib/releaseNotes.ts'))).toEqual([])
  })

  it('the list of notes imports only modules this kernel names', () => {
    expect(runtimeImports(read('src/content/releaseNotes.ts')).sort()).toEqual(['../lib/releaseNotes', './releaseNotesArchive'])
  })

  it('the guides are read as text by one module, eagerly', () => {
    const registry = read('src/lib/helpGuideRegistry.ts')
    expect(registry).toContain("import.meta.glob('../content/help/*.md'")
    expect(registry).toContain("query: '?raw'")
  })

  it('deals the guides over every file, none with more than a tenth of them', () => {
    const slugs = readdirSync(join(root, 'src/content/help')).filter((file) => file.endsWith('.md')).map((file) => file.replace(/\.md$/, ''))
    const counts = new Map<string, number>()
    for (const slug of slugs) counts.set(guideFileFor(slug), (counts.get(guideFileFor(slug)) ?? 0) + 1)
    expect(counts.size).toBe(GUIDE_FILES)
    expect(Math.max(...counts.values())).toBeLessThan(slugs.length / 10)
  })

  it('vite.config.ts builds with it', () => {
    expect(read('vite.config.ts')).toContain('manualChunks: smallFileFor')
  })
})
