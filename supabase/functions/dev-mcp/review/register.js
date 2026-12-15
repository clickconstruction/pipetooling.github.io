import { brief, uuid } from './sources.js'
import { trackingNumber } from './verify-sources.js'

// Keep reviewed facts separate from automatic candidates. Plain notes never become evidence inputs.
export function sourceRegister(rows, jobId) {
  const reg = {
    identities: [],
    property_evidence: [],
    observations: [],
    aliases: [],
    gaps: [],
  }
  const removed = new Set(),
    dates = []
  if (rows.length >= 100)
    reg.gaps.push(
      'Source history reached its 100-entry limit. Check the earlier case history.',
    )
  for (const row of rows) {
    if (row.job_id !== jobId || !uuid.test(row.id) || removed.has(row.id))
      continue
    const s = row.review_source
    if (!s) continue
    if (s.kind === 'withdraw') {
      if (uuid.test(s.target)) removed.add(s.target)
      continue
    }
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(s.as_of) ||
      !Number.isFinite(Date.parse(s.as_of)) ||
      !/^https:\/\/[^\s]{1,1200}$/.test(s.url)
    ) {
      reg.gaps.push('Review the incomplete office source ' + row.id)
      continue
    }
    try {
      const url = new URL(s.url)
      if (url.username || url.password) throw Error()
    } catch {
      reg.gaps.push('Invalid office source link.')
      continue
    }
    const common = {
      url: s.url,
      as_of: s.as_of,
      entry: row.id,
      reviewer: row.author_id,
    }
    const val = (k) => (typeof s[k] === 'string' ? brief(s[k], 240) : undefined)
    const site = {
      ...common,
      address: val('address'),
      county: val('county'),
      lot: val('lot'),
      parcel_id: val('parcel_id'),
    }
    switch (s.kind) {
      case 'deed':
      case 'parcel':
        reg.identities.push({
          ...site,
          name: val('name'),
          role: s.kind === 'deed' ? 'parcel grantee' : 'reviewed parcel',
          status: val('fact'),
        })
        break
      case 'permit':
        reg.property_evidence.push({ ...site, role: val('fact') || 'Permit' })
        break
      case 'tracking':
        reg.observations.push({
          ...common,
          tracking: trackingNumber(s.tracking),
          checked_at: s.as_of,
          fact: val('fact'),
        })
        break
      case 'alias':
        if (val('fact')) reg.aliases.push(val('fact'))
        break
      default:
        continue
    }
    dates.push(s.as_of)
  }
  reg.as_of = dates.sort().at(-1)
  return reg
}
