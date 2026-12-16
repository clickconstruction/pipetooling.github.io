import { createHash } from 'node:crypto'
import { brief } from './sources.js'

export const hash = (value) =>
  createHash('sha256').update(JSON.stringify(value)).digest('hex')

// readerId + jobId come from the authenticated request and the authorized canonical job.
// Revision checks prevent two machines from silently replacing each other's checkpoint.
export function memory(admin, readerId, jobId, slot) {
  const where = { reader_id: readerId, job_id: jobId }
  const table = () => admin.from('job_review_memory')
  async function load(key) {
    const { data, error } = await table()
      .select('payload,revision,expires_at')
      .match({ ...where, slot: key })
      .maybeSingle()
    if (error)
      throw Error(
        'Review history unavailable. Retry without advancing the checkpoint.',
      )
    return data
  }
  const valid = (row) =>
    row && Date.parse(row.expires_at) > Date.now() ? row.payload : null
  function values(key, payload, days) {
    return {
      ...where,
      slot: key,
      payload,
      revision: crypto.randomUUID(),
      expires_at: new Date(Date.now() + days * 86400000).toISOString(),
    }
  }
  return {
    jobId,
    async transact(fn) {
      const row = await load(slot)
      const state = valid(row) ?? {
        queries: {},
        reviewed: {},
        seen: {},
        pages: {},
      }
      for (const [k, v] of Object.entries(state.pages))
        if (Date.now() - v.created > 3600000) delete state.pages[k]
      const value = await fn(state, {
        cached: async (k) => valid(await load(k)),
        store: async (k, data) => {
          const { error } = await table().upsert(values(k, data, 7))
          if (error) throw Error('Attachment cache unavailable')
        },
      })
      if (JSON.stringify(value).length > 80000)
        throw Error(
          'Reply too large. Narrow the requested scope. No checkpoint advanced.',
        )
      for (const key of ['queries', 'reviewed', 'seen', 'pages']) {
        const limit = { queries: 24, reviewed: 6000, seen: 6000, pages: 20 }[
          key
        ]
        const entries = Object.entries(state[key]).sort(([, a], [, b]) =>
          String(a.at ?? a.created ?? a).localeCompare(
            String(b.at ?? b.created ?? b),
          ),
        )
        if (entries.length > limit)
          state[key] = Object.fromEntries(entries.slice(-limit))
      }
      while (
        JSON.stringify(state).length > 3300000 &&
        Object.keys(state.queries).length > 1
      ) {
        const oldest = Object.keys(state.queries).sort((a, b) =>
          state.queries[a].at.localeCompare(state.queries[b].at),
        )[0]
        delete state.queries[oldest]
      }
      const next = values(slot, state, 180)
      const write = row
        ? table()
            .update(next)
            .match({ ...where, slot, revision: row.revision })
        : table().insert(next)
      const { data, error } = await write.select('revision').maybeSingle()
      if (error || data?.revision !== next.revision)
        throw Error(
          'Review checkpoint was not saved. Retry to compare with the latest review.',
        )
      return value
    },
  }
}
export async function withHistory(_reader, id, fn, store) {
  if (store?.jobId !== id) throw Error('Review authorization changed')
  return store.transact(fn)
}
export function excerpt(text, term = '') {
  const s = brief(text, 500000)
  const index = term ? s.toLowerCase().indexOf(term.toLowerCase()) : 0
  const start = Math.max(0, index - 68)
  return (
    (start ? '…' : '') +
    s.slice(start, start + 210) +
    (s.length > start + 210 ? '…' : '')
  )
}

export async function attachment(r, dir, source, q, cache, reviewed, register) {
  const { account, id, name } = source
  const target = { account, id, name }
  // Gmail rechecks the specific attachment and returns the full-file digest even for a one-byte read.
  const check = await r.run('read_mail_file', { ...target, length: 1 })
  const sha = check.sha256
  const exact = (x) =>
    x.account === account && x.id === id && x.name === name && x.sha256 === sha
  if (!/^[a-f0-9]{64}$/.test(sha) || !exact(check))
    throw Error('Attachment identity not confirmed')
  const file = 'text-' + sha
  let saved = cache ? await dir.cached(file) : null
  const reused = !!saved
  if (!saved) {
    let text = '',
      offset = 0,
      part
    for (let n = 0; n < 6; n++) {
      part = await r.run('read_mail_file_text', { ...target, offset })
      if (
        !exact(part) ||
        part.offset !== offset ||
        typeof part.text !== 'string' ||
        !part.text.length
      )
        throw Error('Attachment version or offset changed')
      text += part.text
      if (part.next_offset === null) break
      if (part.next_offset !== text.length)
        throw Error('Attachment text incomplete')
      offset = part.next_offset
    }
    if (part.next_offset !== null || text.length !== part.chars)
      throw Error('Attachment exceeds extraction budget or was truncated')
    saved = {
      text,
      pages: part.pages,
      read: part.pages_read,
      source: part.text_source,
    }
    if (cache) await dir.store(file, saved)
  }
  const ref = hash(['file', sha])
  const partial = saved.pages > 0 && !(saved.read >= saved.pages)
  const prior = register.observations?.some((o) => o.sha256 === sha)
  return {
    name: brief(name, 150),
    ref,
    sha256: sha,
    text_source: saved.source,
    pages: saved.pages,
    pages_read: saved.read,
    partial,
    reused,
    cache_enabled: cache,
    reviewed_at: reviewed[ref] ?? (prior ? register.as_of : undefined),
    matched: !q || saved.text.toLowerCase().includes(q.toLowerCase()),
    excerpt: excerpt(saved.text, q),
  }
}
