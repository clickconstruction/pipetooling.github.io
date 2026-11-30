/**
 * The service worker's install, file by file (punch list #455, step 2).
 *
 * Workbox's own install asks for one file at a time and ends on the first bad answer, with no second try. A
 * device's first install is about 1,000 files, so it ran for minutes, and one 503 among them left the device
 * with no worker at all until the next page load.
 *
 * This loop keeps what that install promised and changes two things. Several files are asked for at once, and a
 * file that fails is asked for again after a wait. The promise it keeps: the install ends well only when every
 * file is on the device. A worker that takes charge still holds its whole build, which `hardReload.ts` and the
 * update pill count on. A file that fails every try ends the install as before. The files that did arrive stay
 * in the cache, so the next try starts from there.
 *
 * Pure: the caller hands in how one file is fetched and kept, and how to wait. `src/sw.ts` hands in Workbox's
 * own one-file handler, so the cache, its keys and what counts as a good answer are Workbox's, unchanged.
 */

/** How many files are asked for at once. A browser asks one host for six at a time on an old connection. */
export const PRECACHE_AT_ONCE = 6

/** The wait before each further try of one file. Two waits make three tries. */
export const PRECACHE_RETRY_WAITS_MS: readonly number[] = [1_000, 3_000]

export type PrecacheInstallOptions = {
  atOnce?: number
  retryWaitsMs?: readonly number[]
  wait?: (ms: number) => Promise<void>
}

export type PrecacheInstallCount = {
  /** Files the install was asked to hold. */
  files: number
  /** Further tries made, over every file. */
  triedAgain: number
}

/** One file failed every try. `cause` is the last failure, in the fetch's or Workbox's own words. */
export class PrecacheInstallError extends Error {
  readonly file: string
  readonly tries: number
  readonly cause: unknown
  constructor(file: string, tries: number, cause: unknown) {
    super(`The install stopped: ${file} failed ${tries} ${tries === 1 ? 'try' : 'tries'}.`)
    this.name = 'PrecacheInstallError'
    this.file = file
    this.tries = tries
    this.cause = cause
  }
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/**
 * Hold every file, `atOnce` at a time. `holdOne` fetches one file and puts it in the cache; it resolves when
 * the file is held (a file already held resolves at once) and rejects when it is not.
 *
 * Rejects with `PrecacheInstallError` once one file has failed every try. No new file is started after that.
 * The files already under way are left to end, so what arrives is kept, and their own failures are not raised.
 */
export async function installPrecache<File>(
  files: readonly File[],
  holdOne: (file: File) => Promise<unknown>,
  nameOf: (file: File) => string,
  options: PrecacheInstallOptions = {},
): Promise<PrecacheInstallCount> {
  const atOnce = Math.max(1, Math.floor(options.atOnce ?? PRECACHE_AT_ONCE))
  const waits = options.retryWaitsMs ?? PRECACHE_RETRY_WAITS_MS
  const wait = options.wait ?? sleep

  let next = 0
  let triedAgain = 0
  // Held on an object: a lane reads what another lane wrote, across an await.
  const state: { stopped: PrecacheInstallError | null } = { stopped: null }

  async function holdWithTries(file: File): Promise<void> {
    for (let attempt = 0; ; attempt++) {
      try {
        await holdOne(file)
        return
      } catch (cause) {
        // Another file has already ended the install: this one's further tries would only hold the event open.
        if (state.stopped) return
        if (attempt >= waits.length) {
          state.stopped = new PrecacheInstallError(nameOf(file), attempt + 1, cause)
          return
        }
        triedAgain++
        await wait(waits[attempt] ?? 0)
        if (state.stopped) return
      }
    }
  }

  async function lane(): Promise<void> {
    while (!state.stopped && next < files.length) {
      const file = files[next++] as File
      await holdWithTries(file)
    }
  }

  await Promise.all(Array.from({ length: Math.min(atOnce, files.length) }, lane))
  if (state.stopped) throw state.stopped
  return { files: files.length, triedAgain }
}

/** One line of the build's list, as the build writes it: a hashed file by its address alone, or with a revision. */
export type PrecacheListEntry = string | { url: string; revision?: string | null }

/**
 * How the browser's own HTTP cache is used for each file, by its whole address. A file with a revision has no
 * hash in its name, so the same address can hold new words: it is asked for with `reload`, past the HTTP cache.
 * A hashed file is asked for with `default`. Workbox's own install makes the same choice.
 */
export function precacheCacheModes(entries: readonly PrecacheListEntry[], base: string): Map<string, 'reload' | 'default'> {
  const modes = new Map<string, 'reload' | 'default'>()
  for (const entry of entries) {
    const url = typeof entry === 'string' ? entry : entry.url
    const revised = typeof entry !== 'string' && !!entry.revision
    modes.set(new URL(url, base).href, revised ? 'reload' : 'default')
  }
  return modes
}
