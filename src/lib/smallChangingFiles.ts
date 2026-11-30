/**
 * What changes on every merge rides in small files of its own (punch list #455, after step 3).
 *
 * Since v2.9007 a merge renames only the scripts whose own bytes changed. Three large ones still changed on
 * almost every merge. Every PR adds a release note, and all 7,769 notes were inside the Settings page's script
 * (5.2 of its 6.2 MB). Most PRs touch a guide, and all 571 guides' words were one script (3.8 MB). The entry
 * script (3.1 MB) held the app's version, which every release note moves. A merge cost a device 4.2 MB.
 *
 * `smallFileFor` is the build's `manualChunks` (vite.config.ts): it names the file a module is built into.
 * Release notes ride 200 to a file by number, so a new note changes one file of about 90 kB and a file of old
 * notes never changes again. The guides' words ride in 32 files by the guide's name. The version is a file of
 * its own. A merge that leaves the entry's code alone costs a device about 0.3 MB.
 *
 * Every module named here is a leaf: it imports nothing at run time. Rollup puts whatever a named module
 * imports into the same file, so a module with imports would drag shared code out of the entry script
 * (`smallChangingFiles.test.ts` reads each one's imports).
 */

/** Release notes to a file. v2.8800 to v2.8999 are `release-notes-8800`. */
export const RELEASE_NOTES_PER_FILE = 200
/** The guides' words are dealt over this many files by name. */
export const GUIDE_FILES = 32

/** FNV-1a over a guide's name: the same name is the same file in every build. */
function nameNumber(name: string): number {
  let hash = 2166136261
  for (let i = 0; i < name.length; i++) {
    hash ^= name.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

/** The file one guide's words ride in, `guides-00` to `guides-31`. */
export function guideFileFor(slug: string): string {
  return `guides-${String(nameNumber(slug) % GUIDE_FILES).padStart(2, '0')}`
}

/** The file one release note rides in, by its number. */
export function releaseNoteFileFor(number: number): string {
  return `release-notes-${Math.floor(number / RELEASE_NOTES_PER_FILE) * RELEASE_NOTES_PER_FILE}`
}

/**
 * The name of the file a module is built into, or undefined to leave it where the build puts it.
 * `id` is the build's own id for the module: a path, with a query for a guide read as text.
 */
export function smallFileFor(id: string): string | undefined {
  if (id === '\0virtual:app-version') return 'app-version'
  const [path = '', query = ''] = id.replace(/\\/g, '/').split('?')
  const note = /\/src\/content\/releaseNotes\/v2\.(\d+)\.ts$/.exec(path)
  if (note) return releaseNoteFileFor(Number(note[1]))
  if (path.endsWith('/src/content/releaseNotesArchive.ts')) return 'release-notes-archive'
  // The list of every note and its small kernel: the list's code names each note, so it changes with each one.
  if (path.endsWith('/src/content/releaseNotes.ts') || path.endsWith('/src/lib/releaseNotes.ts')) return 'release-notes'
  const guide = /\/src\/content\/help\/([^/]+)\.md$/.exec(path)
  if (guide && query.split('&').includes('raw')) return guideFileFor(guide[1]!)
  return undefined
}
