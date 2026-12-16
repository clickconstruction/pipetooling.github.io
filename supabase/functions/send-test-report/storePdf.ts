type StorageFailure = { message: string; error?: string; code?: string; statusCode?: string }
type Attempt = { id: string | null; created_at: string | null }
type StoreResult = { ok: true; path: string } | { ok: false; status: number; error: string }

function duplicate(error: StorageFailure) {
  return error.error === 'Duplicate' || error.code === 'Duplicate' || error.statusCode === 'Duplicate' ||
    /^(?:the )?resource already exists\.?$/i.test(error.message.trim())
}

const busy = {
  ok: false,
  status: 409,
  error: 'Another send may be in progress. Wait five minutes, then check Sent from this job before trying again.',
} as const

/** A PDF can outlive an interrupted send. Keep the version and every prior file.
 * Concurrent retries of the same attempt must compete for ONE create-only path. */
export async function storeReportPdf(path: string, io: {
  upload: (key: string) => Promise<StorageFailure | null>
  latest: (prefix: string) => Promise<Attempt | null>
  checkBeforeRetry: (since: string) => Promise<string | null>
}): Promise<StoreResult> {
  const error = await io.upload(path)
  if (!error) return { ok: true, path }
  if (!duplicate(error)) return { ok: false, status: 500, error: `Could not store the PDF: ${error.message}` }

  // Include the dot so v1 never matches v10. A retry is itself the next attempt's predecessor.
  const prefix = path.slice(path.lastIndexOf('/') + 1, path.lastIndexOf('.') + 1)
  const last = await io.latest(prefix)
  const created = Date.parse(last?.created_at ?? '')
  if (!last?.id || !last.created_at || !Number.isFinite(created)) {
    return { ok: false, status: 500, error: 'Could not check the previous PDF. Check Sent from this job before trying again.' }
  }
  if (Date.now() - created < 5 * 60_000) return busy
  const reason = await io.checkBeforeRetry(last.created_at)
  if (reason) return { ok: false, status: 409, error: reason }

  const retryPath = path.replace(/\.pdf$/, `.retry-${last.id}.pdf`)
  const retryError = await io.upload(retryPath)
  if (!retryError) return { ok: true, path: retryPath }
  if (duplicate(retryError)) return busy
  return { ok: false, status: 500, error: `Could not store the PDF: ${retryError.message}` }
}
