/**
 * Which sends of a recorded notice still owe a tracking number (v2.4119).
 * A certified or courier send with a blank number is proof of service the
 * affidavit cannot lean on yet; email carries its resend id, hand delivery
 * carries who signed. Shared by the Lien desk's Sent footer, the Lien
 * window's Filings list and the Dashboard's watch — pure.
 */

/** A send; `via` and `piece_id` ride on a send a mail provider carries (the Docsmit train, PR 1), so its number is the provider's to fill. */
export type LienSendLike = { recipient: string; method: string; tracking: string; destination?: string; sent_on?: string; via?: string; piece_id?: string; /** A photo of the mail receipt in the job's Drive folder (punch list #314): a filed affidavit's copies carry one. */ receipt_url?: string }

export const TRACKING_CONFLICT = 'Check both receipts. Each envelope has its own tracking number. Correct the number or leave it blank and add it later.'

export function trackingKey(value: string | null | undefined) {
  return (value ?? '').replace(/[^a-z0-9]/gi, '').toUpperCase()
}

export function conflictingTracking(sends: readonly LienSendLike[]) {
  const seen = new Map<string, string>()
  for (const s of sends) {
    const number = trackingKey(s.tracking)
    if (!number || !trackedMethod(s.method)) continue
    const envelope = JSON.stringify([s.recipient, s.destination, s.sent_on, s.method, s.piece_id])
    if (seen.has(number) && seen.get(number) !== envelope) return true
    seen.set(number, envelope)
  }
  return false
}

/** A carrier that hands back a number for each envelope: certified mail and a traceable courier. */
export function trackedMethod(method: string): boolean {
  return method === 'certified_mail' || method === 'traceable_courier'
}

/** A blank number on a send a provider carries is coming, not owed: the office cannot type what USPS has not assigned yet. */
export function sendTrackingComing(s: Pick<LienSendLike, 'method' | 'tracking' | 'via' | 'piece_id'>): boolean {
  return trackedMethod(s.method) && !(s.tracking ?? '').trim() && !!(s.via ?? '').trim() && !!(s.piece_id ?? '').trim()
}

export function sendNeedsTracking(s: Pick<LienSendLike, 'method' | 'tracking' | 'via' | 'piece_id'>): boolean {
  return trackedMethod(s.method) && !(s.tracking ?? '').trim() && !sendTrackingComing(s)
}

/** The `sends` JSON of a `job_lien_filings` row as typed sends; anything malformed is skipped. */
export function parseLienSends(raw: unknown): LienSendLike[] {
  if (!Array.isArray(raw)) return []
  const out: LienSendLike[] = []
  for (const v of raw) {
    if (v == null || typeof v !== 'object') continue
    const r = v as Record<string, unknown>
    if (typeof r.recipient !== 'string' || typeof r.method !== 'string') continue
    const send: LienSendLike = { recipient: r.recipient, method: r.method, tracking: typeof r.tracking === 'string' ? r.tracking : '', sent_on: typeof r.sent_on === 'string' ? r.sent_on : undefined }
    if (typeof r.destination === 'string') send.destination = r.destination
    if (typeof r.via === 'string' && r.via.trim()) send.via = r.via
    if (typeof r.piece_id === 'string' && r.piece_id.trim()) send.piece_id = r.piece_id
    if (typeof r.receipt_url === 'string' && r.receipt_url.trim()) send.receipt_url = r.receipt_url
    out.push(send)
  }
  return out
}

export function sendsTrackingOwed(raw: unknown): LienSendLike[] {
  const sends = parseLienSends(raw)
  return sends.filter(s => sendNeedsTracking(s) || sends.some(other => conflictingTracking([s, other])))
}

/** The sends whose number a provider will bring: shown as "coming", never nagged for. */
export function sendsTrackingComing(raw: unknown): LienSendLike[] {
  return parseLienSends(raw).filter(sendTrackingComing)
}

/** The lengths a certified mail number comes in, as words: the hint under a number box. */
export const CERTIFIED_DIGITS_WORDS = '20 or 22'

export type TrackingShape = { ok: boolean; hint: string; digits: number }

/**
 * The shape of a mail number for the way the paper went (v2.4119). A certified mail label carries 20 digits or 22, by
 * the label: the ones the office buys at the counter carry 22. A courier number is any non-empty string, and email and
 * hand delivery need none. Here since v2.7705, out of the run's kernel, so the run window, the desk's *add the number*
 * and the record of a notice already mailed check a number with one rule, and the dev seat's copy carries it.
 */
export function trackingShape(method: string, tracking: string): TrackingShape {
  const raw = (tracking ?? '').trim()
  if (method === 'email' || method === 'hand') return { ok: true, hint: '', digits: 0 }
  if (!raw) return { ok: false, hint: '', digits: 0 }
  const digits = raw.replace(/\D/g, '').length
  if (method === 'certified_mail') {
    if (digits === 20 || digits === 22) return { ok: true, hint: `${digits} digits · certified`, digits }
    return { ok: false, hint: `${digits} digits — a certified number has ${CERTIFIED_DIGITS_WORDS}`, digits }
  }
  return { ok: true, hint: '', digits }
}

/** The same sends with one recipient's number filled in — what the "add the number" door writes back. */
export function withTracking(raw: unknown, recipient: string, tracking: string, copyIndex?: number): LienSendLike[] {
  // Preserve the envelope snapshot, receipts and any provider metadata on corrections.
  return Array.isArray(raw) ? raw.filter(s => typeof s?.recipient === "string" && typeof s.method === "string").map((s, index) => s.recipient === recipient && (copyIndex == null || index === copyIndex) ? { ...s, tracking: tracking.trim() } : s) : []
}

export const LIEN_SEND_RECIPIENT_WORDS: Record<string, string> = { owner: 'Owner of record', original_contractor: 'Original contractor' }
