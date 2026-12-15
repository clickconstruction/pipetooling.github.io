import { calendarYmdInAppTzFromIso } from '../../_shared/appTimeZone.ts'
import { brief, uniq } from './sources.js'
import {
  countyKey,
  postalProblem,
  refreshSources,
  trackingNumber,
  trackingUrl,
} from './verify-sources.js'

const key = (s) =>
  String(s ?? '')
    .toUpperCase()
    .replace(/&/g, 'AND')
    .replace(/[^A-Z0-9]/g, '')
const house = (s) => /^\s*(\d+[a-z]?)\b/i.exec(s ?? '')?.[1]?.toUpperCase()
const lot = (s) =>
  /\bLOT\s*#?\s*(\d+[A-Z]?)\b/i.exec(s ?? '')?.[1]?.toUpperCase()
const different = (a, b) => key(a) && key(b) && key(a) !== key(b)
const list = (a) => (Array.isArray(a) ? a : [])
const dateOf = (v) =>
  v?.length === 10 ? v : calendarYmdInAppTzFromIso(v ?? '')

export async function verifyCase(
  { core, data, register, today, live, r },
  providers,
) {
  const job = core.job.job,
    property = data.property[0] ?? {},
    liens = core.liens
  const grantees = list(register.identities).filter(
    (p) => p.role === 'parcel grantee',
  )
  const grantee = grantees.length === 1 ? grantees[0] : null
  const records = list(register.identities).filter(
    (p) => p.role === 'reviewed parcel' && key(p.parcel_id),
  )
  const conflicts = [],
    gaps = [],
    warnings = [],
    decisions = []
  function flag(code, summary, sources) {
    conflicts.push({ code, summary, sources })
    warnings.push(summary)
  }
  const pieces = new Map()
  function piece(raw) {
    const tracking = trackingNumber(raw)
    if (!tracking) {
      if (raw)
        gaps.push('Invalid tracking number. Check the original mailing record.')
      return
    }
    if (!pieces.has(tracking))
      pieces.set(tracking, {
        tracking,
        url: trackingUrl(tracking),
        sends: [],
        app: [],
        reviewed: [],
      })
    return pieces.get(tracking)
  }
  const filings = list(liens.job_lien_filings).filter((f) => !f.voided_at)
  for (const f of filings) {
    for (const send of list(f.sends)) {
      const p = piece(send.tracking)
      if (!p) {
        if (/certified|mail/i.test(send.method ?? ''))
          gaps.push(
            'No usable tracking for ' + f.kind + ' ' + send.recipient + '.',
          )
        continue
      }
      p.sends.push({
        filing_id: f.id,
        kind: f.kind,
        recipient: send.recipient,
        sent: send.sent_on,
      })
    }
  }
  for (const row of list(liens.mail_pieces)) {
    const p = piece(row.usps_tracking)
    p?.app.push({
      name: row.organization || row.name,
      status: row.delivery_status || row.status,
      as_of: row.delivery_as_of || row.delivered_at,
      problem: brief(row.problem),
      delivered: row.delivered_at,
    })
    if (!p && (row.problem || postalProblem(row.delivery_status)))
      warnings.push(
        'Mailing issue without matched tracking. Check ' +
          (row.name || row.kind) +
          '.',
      )
  }
  for (const obs of list(register.observations).filter((o) => o.tracking)) {
    piece(obs.tracking)?.reviewed.push({
      as_of: obs.checked_at || register.as_of,
      fact: brief(obs.fact, 260),
    })
  }
  const numbers = [...pieces.keys()]
  const result = live
    ? await refreshSources({ job, property, register, numbers, r }, providers)
    : { parcels: [], postal: [], gaps: [] }
  gaps.push(...result.gaps)
  if (!live)
    gaps.push(
      'Live parcel and postal checks not requested. Use parts ["verification"] to refresh.',
    )
  if (!property.parcel_id) gaps.push('No parcel ID on the linked app property.')
  if (!grantee?.parcel_id || !register.as_of || !grantee?.url)
    gaps.push(
      'No single dated deed reference with a parcel ID. Confirm ownership independently.',
    )
  if (grantees.length > 1)
    warnings.push(
      'Multiple grantees in prior evidence. Confirm the property and all recipients.',
    )
  const appParcel = property.parcel_id
  const savedOwner = property.owner_company || property.owner_name
  const sources = ['ClickTooling job ' + (job.label || job.id)]
  const facts = [
    {
      source: sources[0],
      address: job.job_address,
      parcel_id: appParcel,
      owner: savedOwner,
      county: property.county,
      lot: lot(property.legal_description),
      as_of: property.owner_confirmed_at,
      tax_year: property.parcel_tax_year,
    },
  ]
  if (
    property.address &&
    different(house(job.job_address), house(property.address))
  )
    flag(
      'job_property_address',
      'The linked property and the job show different street numbers.',
      sources,
    )
  for (const row of [
    ...records,
    ...grantees,
    ...list(register.property_evidence),
  ]) {
    facts.push({
      source: row.role,
      parcel_id: row.parcel_id,
      county: row.county,
      owner: row.name,
      lot: row.lot,
      address: row.address,
      url: row.url,
      as_of: row.as_of || register.as_of,
    })
  }
  for (const parcel of result.parcels) {
    facts.push({ ...parcel, lot: lot(parcel.legal), as_of: result.checked_at })
    if (!parcel.tax_year || Number(parcel.tax_year) < Number(today.slice(0, 4)))
      gaps.push('Older or undated parcel roll for ' + parcel.parcel_id + '.')
    if (different(countyKey(parcel.county), countyKey(property.county)))
      flag('county', 'Parcel county differs from the app county.', [
        ...sources,
        parcel.source,
      ])
    if (
      parcel.source.startsWith('Texas') &&
      different(parcel.parcel_id, appParcel)
    )
      flag(
        'map_candidate',
        'The Texas map point suggests ' +
          parcel.parcel_id +
          ' instead of ' +
          appParcel +
          '. Review the location.',
        [...sources, parcel.source],
      )
  }
  const owners = list(core.context.job_property_owners)
  for (const o of owners) {
    const name = o.company_name || o.owner_name
    if (name) facts.push({ source: 'Job owner', owner: name })
  }
  const variants = (select) => uniq(facts.map(select).filter(Boolean).map(key))
  const labels = (select) =>
    uniq(
      facts
        .filter(select)
        .map((f) => f.source + (f.parcel_id ? ' ' + f.parcel_id : '')),
    )
  const checks = [
    ['parcel', (f) => f.parcel_id, 'Parcel identifiers'],
    ['owner', (f) => f.owner, 'Owner names'],
    ['lot', (f) => f.lot, 'Lot numbers'],
    ['street_number', (f) => house(f.address), 'Street numbers'],
  ]
  for (const [code, select, label] of checks) {
    if (variants(select).length > 1) {
      const values = new Map()
      for (const fact of facts) {
        const v = select(fact)
        if (v && !values.has(key(v))) values.set(key(v), brief(v, 90))
      }
      flag(
        code,
        label + ' differ (' + [...values.values()].join(' / ') + ').',
        labels(select),
      )
    }
  }
  if (conflicts.length)
    decisions.push(
      'Reconcile the job, permit, parcel and deed with a named reviewer before relying on the property or recipient.',
    )
  if (grantee?.name && filings.some((f) => /^notice/.test(f.kind))) {
    for (const f of filings.filter((f) => /^notice/.test(f.kind))) {
      const matched = list(f.sends)
        .filter((s) => s.recipient === 'owner')
        .some((s) => {
          const p = pieces.get(trackingNumber(s.tracking))
          return [
            s.name,
            s.recipient_name,
            ...(p?.app ?? []).map((a) => a.name),
          ].some((n) => key(n) && key(n) === key(grantee.name))
        })
      if (!matched) {
        gaps.push(
          'No named owner copy matched to ' +
            grantee.name +
            ' in notice ' +
            f.id +
            '. A recipient role or scan alone does not identify the addressee.',
        )
        decisions.push(
          'Locate the exact addressed copy and mailing receipt for ' +
            grantee.name +
            ' or document the gap.',
        )
      }
    }
  }
  for (const p of pieces.values()) {
    p.usps = result.postal.find((x) => x.tracking === p.tracking)
    const notes = [
      ...p.reviewed.map((a) => a.fact),
      ...p.app.flatMap((a) => [a.problem, a.status]),
      p.usps?.status,
      p.usps?.exception?.event,
    ]
    if (notes.some(postalProblem)) {
      flag(
        'postal_exception',
        'Return or delivery problem reported for ' +
          p.tracking +
          '. Check the latest scan and retain the envelope.',
        [p.url, ...p.sends.map((s) => s.filing_id)],
      )
      if (
        p.app.some((a) => a.delivered) ||
        /^delivered$/i.test(p.usps?.category ?? '')
      )
        warnings.push(
          'Review delivery and exception events together for ' +
            p.tracking +
            '.',
        )
    }
    if (uniq(p.sends.map((s) => s.recipient)).length > 1)
      flag(
        'tracking_reuse',
        'One mail number is assigned to different recipient roles (' +
          p.tracking +
          ').',
        [p.url],
      )
    for (const s of p.sends)
      if (
        p.app.some((a) => a.delivered && dateOf(a.delivered) < dateOf(s.sent))
      )
        flag(
          'postal_sequence',
          'Delivery predates the recorded send date for ' + p.tracking + '.',
          [p.url, s.filing_id],
        )
    if (!p.usps && !p.app.length && !p.reviewed.length)
      gaps.push('No tracking status available for ' + p.tracking + '.')
  }
  if (!numbers.length && filings.length)
    gaps.push(
      'No usable tracking numbers found on visible filing or mail records.',
    )
  const coverage =
    (live ? 'Live checks requested. ' : 'Stored evidence only. ') +
    result.parcels.length +
    ' fresh parcel records. ' +
    result.postal.length +
    ' of ' +
    numbers.length +
    ' tracking numbers refreshed with USPS.'
  return {
    warnings: uniq(warnings),
    decisions: uniq(decisions),
    gaps: uniq(gaps),
    conflicts,
    verification: {
      coverage,
      checked_at: result.checked_at,
      needs_browser: live
        ? [...pieces.values()].filter((p) => !p.usps).map((p) => p.url)
        : [],
      scope:
        'Cross-check only. Map points and assessment rolls cannot establish title. A tracking scan cannot establish contents or the legal recipient.',
      property: facts,
      postal: [...pieces.values()],
      issues: uniq(gaps),
    },
  }
}
