import type { DeliveryArrivalIo } from './deliveryArrivalIo'
import { LANDING_FAILED, landedWords, type Landing } from './deliveryLanding'
import { loadJob } from './onSiteStore'
import { formatErrorMessage } from '../../utils/errorHandling'

export const inventoryChanged = new EventTarget()
export const refresh = () => { inventoryChanged.dispatchEvent(new Event('refresh')) }

export type Result = { message: string; retry: boolean; blocked?: boolean }

/** Start on receipt, even if the sheet was closed during the arrival write. A lost reply may mean a committed post. */
export async function postInventory(io: DeliveryArrivalIo, arrivalId: string, jobId: string, onLanded?: (jobId: string) => void, retry = false, signal?: AbortSignal): Promise<Result> {
  let landing: Landing | null = null
  let detail = ''
  try {
    // Never post on a manual retry until the server confirms that this exact receipt is still pending.
    // An unreadable receipt must not turn an old schema or an office-handled order into a second posting.
    if (retry && io.receipt) landing = await io.receipt(arrivalId)
    // Leaving the retry view can stop the next step, never a request already sent.
    if (!landing && !signal?.aborted) landing = await io.land(arrivalId)
  } catch (error) {
    detail = formatErrorMessage(error, '')
    if (error && typeof error === 'object' && 'code' in error && error.code === '42501') {
      return { message: 'Only the person who took this delivery can update inventory while they still have access to this job. Ask the office for help.', retry: false, blocked: true }
    }
  }
  if (!landing && io.receipt && !signal?.aborted) {
    // The connection may have dropped after commit. If the read fails too, the next press checks again.
    landing = await io.receipt(arrivalId).catch(() => null)
  }
  if (!landing) return { message: [LANDING_FAILED, detail].filter(Boolean).join(' '), retry: true }
  if (landing.why === 'no_place') return { message: 'Arrival saved. Ask the office to free the box name Unsorted, then retry.', retry: true }
  if (!signal?.aborted && (landing.landed || landing.why === 'already')) {
    if (onLanded) onLanded(jobId)
    else void loadJob(jobId, { force: true, quiet: true })
  }
  return { message: landedWords(landing), retry: false, blocked: landing.why === 'changed' || landing.why === 'unconfirmed' }
}

/** Refresh if the first attempt finished after the sheet closed. Nothing is persisted in this browser. */
export function startInventory(io: DeliveryArrivalIo, arrivalId: string, jobId: string, onLanded?: (jobId: string) => void) {
  return postInventory(io, arrivalId, jobId, onLanded).finally(refresh)
}
