import { brief, day } from './sources.js'
import { hash, excerpt } from './evidence-store.js'

const sourceKey = (h) => hash([h.account, h.id])
const cleanDate = (h) => Date.parse(h.date) || 0
export function groupMail(hits) {
  const buckets = new Map(),
    seen = new Set()
  for (const h of [...hits].sort(
    (a, b) =>
      cleanDate(b) - cleanDate(a) || sourceKey(a).localeCompare(sourceKey(b)),
  )) {
    const key = sourceKey(h)
    if (seen.has(key)) continue
    seen.add(key)
    const headers = [
      h.from,
      h.to,
      h.cc,
      h.subject,
      h.snippet,
      h.attachment_hashes,
    ]
    const rfc = h.message_id ?? h.rfc_message_id
    const digest = hash([rfc, headers])
    const groups = buckets.get(digest) ?? []
    const same = groups.find(
      (g) =>
        !g.copies.some((x) => x.account === h.account) &&
        (rfc ||
          (h.from &&
            h.snippet &&
            cleanDate(h) &&
            Math.abs(cleanDate(g.first) - cleanDate(h)) <= 60000)),
    )
    const copy = { account: h.account, id: h.id }
    if (same) same.copies.push(copy)
    else
      groups.push({
        first: h,
        copies: [copy],
        basis: rfc
          ? 'message-id + headers'
          : 'probable, matching headers and snippet within 60s',
      })
    buckets.set(digest, groups)
  }
  return [...buckets.values()].flat().map(({ first: h, copies, basis }) => ({
    source: 'mail',
    url:
      'https://mail.google.com/mail/u/?authuser=' +
      encodeURIComponent(h.account) +
      '#all/' +
      encodeURIComponent(h.id),
    ref: hash([
      'mail',
      sourceKey(h),
      h.message_id ?? h.rfc_message_id ?? h.date,
      h.from,
      h.to,
      h.cc,
      h.subject,
      h.snippet,
      h.attachment_hashes,
    ]),
    date: h.date,
    title: brief(h.subject, 130),
    from: brief(h.from, 95),
    excerpt: excerpt(h.snippet),
    copies,
    grouped_by: copies.length > 1 ? basis : undefined,
    versions: copies.map((c) =>
      hash([sourceKey(c), h.subject, h.snippet, h.attachment_hashes]),
    ),
  }))
}

const backTwo = (at) => day(new Date(Date.parse(at) - 2 * 86400000))
const later = (a, b) => (a && a > b ? a : b)
export async function mailScan(r, q, since, previous, changes, now, gaps) {
  const dates = previous?.accounts ?? {}
  const last = changes && previous?.at
  const start = last ? later(since, backTwo(last)) : since
  const opts = { q, include_archived: true }
  const found = new Map(),
    refused = new Map(),
    pending = new Set(),
    windows = new Map()
  const updated = { ...dates }
  let calls = 0
  async function query(accounts, from, max, until) {
    const search = until ? q + ' before:' + until : q
    const params = {
      ...opts,
      q: search,
      max,
      ...(accounts ? { accounts } : {}),
      ...(from ? { since: from } : {}),
    }
    for (;;) {
      if (calls >= 16) throw Error('Mail search budget reached')
      calls++
      try {
        const res = await r.run('search_mail', params)
        if (
          ![res.accounts, res.hits, res.refused].every(Array.isArray) ||
          res.searched !== res.accounts.length ||
          (accounts &&
            accounts.some(
              (account) =>
                ![...res.accounts, ...res.refused].some(
                  (a) => a.account === account,
                ),
            )) ||
          res.accounts.some(
            (a) =>
              typeof a.more !== 'boolean' ||
              a.hits !== res.hits.filter((h) => h.account === a.account).length,
          ) ||
          res.hits.some(
            (h) => !h.id || !res.accounts.some((a) => a.account === h.account),
          )
        )
          throw Error('Incomplete mailbox response')
        return res
      } catch (e) {
        if (!/oversized/.test(e.message) || params.max <= 2) throw e
        params.max = Math.floor(params.max / 2)
      }
    }
  }
  function add(res, from) {
    for (const a of res.accounts) {
      windows.set(a.account, from ?? 'all dates')
      const items = found.get(a.account) ?? new Map()
      for (const h of res.hits) if (h.account === a.account) items.set(h.id, h)
      found.set(a.account, items)
      if (a.more) pending.add(a.account)
      else pending.delete(a.account)
    }
    for (const a of res.refused) {
      refused.set(
        a.account,
        /no mailbox/.test(a.why) ? 'no mailbox' : 'read refused',
      )
      found.delete(a.account)
      pending.delete(a.account)
    }
  }
  const initial = await r.safe(
    'Workspace search',
    () => query(null, start, 10),
    null,
  )
  if (initial) add(initial, start)
  if (!initial?.accounts?.length) gaps.push('No successful mailbox coverage.')
  const missing = []
  // A refused, capped, or newly added mailbox needs its own earlier window.
  for (const { account } of initial?.accounts ?? []) {
    const from =
      last && dates[account] ? later(since, backTwo(dates[account])) : since
    if (from !== start) {
      const res = await r.safe(
        'Mailbox catch-up',
        () => query([account], from, 45),
        null,
      )
      if (!res?.accounts.some((a) => a.account === account)) {
        if (res) add(res, from)
        missing.push(account)
        continue
      }
      add(res, from)
    }
    // One-second overlap avoids dropping messages with the same timestamp.
    for (let page = 0; pending.has(account) && page < 5; page++) {
      const items = found.get(account)
      const oldest = Math.min(...[...items.values()].map(cleanDate))
      const before = oldest ? Math.floor(oldest / 1000) + 1 : undefined
      const count = items.size
      const res = await r.safe(
        'Mailbox continuation',
        () => query([account], from, 50, before),
        null,
      )
      if (!res) break
      add(res, from)
      if (!found.has(account) || items.size === count) break
    }
    if (found.has(account) && !pending.has(account)) updated[account] = now
  }
  if (refused.size)
    gaps.push('Unavailable mailboxes are listed in coverage.mail.unavailable.')
  if (pending.size || missing.length)
    gaps.push(
      'Some mailbox windows are incomplete. Narrow the query or date range.',
    )
  const raw = [...found.values()].flatMap((m) => [...m.values()])
  const rows = groupMail(raw)
  const noSnippet = rows.filter((row) => !row.excerpt).length
  if (noSnippet)
    gaps.push(
      noSnippet +
        ' messages have no usable snippet. Open selected originals to check them.',
    )
  const windowsByDate = {}
  for (const [email, date] of windows)
    if (found.has(email)) (windowsByDate[date] ??= []).push(email)
  const coverage = {
    query: q,
    from: start ?? 'all dates',
    through: now,
    archived_included: true,
    searched: found.size,
    attempted: initial
      ? initial.accounts.length + initial.refused.length
      : null,
    windows: windowsByDate,
    unavailable: Object.fromEntries(refused),
    capped: [...pending],
    incomplete_history: missing,
    raw: raw.length,
    without_excerpt: noSnippet,
    search_calls: calls,
    grouped: rows.length,
    duplicates_suppressed: raw.length - rows.length,
    scope:
      'Known Workspace logins only. Groups and unlisted addresses unverified. Snippets only. Attachments require selection.',
  }
  return { rows, coverage, accounts: updated }
}
