import { beforeAll } from 'vitest'

/** The longest the first read of a file's lazy parts may take before the file's tests are given up on. */
const READ_LIMIT_MS = 60_000

/**
 * Reads a file's lazily loaded parts before its tests start (finding 485).
 *
 * A host that holds a part behind `lazy(() => import('./Part'))` reads the part's file the first time it draws
 * it. In a test that first read is inside the test, under whatever the next `findBy*` or `waitFor` allows: one
 * second. Alone it fits. On a loaded merge-queue shard the file and everything it imports can take longer, and a
 * pull request that never touched the screen is dropped from the queue (finding 452, the Theme draft panel).
 *
 * The cure is not a longer wait: `renderSmokeMocks.tsx`'s rule holds, wall time on a loaded machine measures
 * load. With the part read ahead, the host's own `import()` is answered from the module registry on the next
 * tick, and the test's wait is on React alone. A file's `vi.mock` calls are hoisted above this, so the part is
 * read with the same stand-ins the test gives it.
 *
 *   loadAhead(() => import('./LensThemeDraft'))
 *
 * Call it at the top of a test file, once, with every part its hosts draw lazily. A part the test stands in
 * with `vi.mock`, and a part no test of the file draws, needs none.
 */
export function loadAhead(...parts: Array<() => Promise<unknown>>): void {
  // A limit, not a wait: nothing is timed here, and a part that never loads should end the file, not hang it.
  beforeAll(async () => {
    await Promise.all(parts.map((part) => part()))
  }, READ_LIMIT_MS)
}
