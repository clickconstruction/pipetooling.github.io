import { calendarYmdInAppTzFromIso } from '../../_shared/appTimeZone.ts'
import { brief, eq, within, uniq, issueHistory } from './sources.js'
import { excerpt, hash } from './evidence-store.js'

export async function appScan(r, job, sources, q, since, gaps) {
  const rows = [],
    counts = {},
    id = job.id
  const home = 'https://clicktooling.com'
  const byJob = [eq('job_id', id)],
    live = { column: 'voided_at', op: 'is', value: null }
  const selected = (k) => sources.includes(k)
  const add = (source, data, title, date, text, url, match = false) => {
    counts[source] = (counts[source] ?? 0) + 1
    if (
      since &&
      date &&
      (date.length === 10 ? date : calendarYmdInAppTzFromIso(date)) < since
    )
      return
    const content = [title, text].filter(Boolean).join(' ')
    if (q && !match && !content.toLowerCase().includes(q.toLowerCase())) return
    rows.push({
      source,
      ref: hash([source, data]),
      date,
      title: brief(title, 125),
      excerpt: excerpt(text || title, q),
      url: url ?? home + '/jobs?jobDetail=' + id,
    })
  }
  const read = (table, cols, filters, order, limit) =>
    r.safe(table, () => r.rows(table, cols, filters, order, limit))
  if (selected('case')) {
    const history = await issueHistory(r, id, 10)
    if (history.status === 'older entries possible')
      gaps.push(
        'Only the latest 80 case entries were searched. Use Review issue for earlier history.',
      )
    for (const entry of history.rows)
      add(
        'case',
        entry,
        [entry.kind, entry.author?.name].filter(Boolean).join(' · '),
        entry.created_at,
        entry.body,
      )
  }
  if (selected('activity')) {
    for (const m of await read(
      'messages',
      'id,at,channel,subject,who_text,summary,body',
      [eq('jobs_ledger_id', id)],
      'at',
      45,
    ))
      add(
        'messages',
        m,
        [m.channel, m.who_text, m.subject].join(' '),
        m.at,
        [m.summary, m.body].join(' '),
      )
    for (const n of await read(
      'jobs_ledger_thread_notes',
      'id,created_at,body',
      byJob,
      'created_at',
      60,
    ))
      add('job notes', n, 'Job note', n.created_at, n.body)
    for (const f of await read(
      'clock_sessions',
      'id,work_date,notes',
      [
        eq('job_ledger_id', id),
        { column: 'rejected_at', op: 'is', value: null },
        { column: 'revoked_at', op: 'is', value: null },
      ],
      'work_date',
      100,
    ))
      if (f.notes?.trim())
        add('field notes', f, 'Field note', f.work_date, f.notes)
  }
  if (selected('sent')) {
    for (const s of await read(
      'sent_documents',
      'id,sent_at,subject,title,kind,recipient_name,how,copy_hash',
      [
        eq('job_ids', '{' + id + '}'),
        { column: 'person_id', op: 'is', value: null },
      ],
      'sent_at',
      100,
    ))
      add(
        'sent',
        s,
        s.title || s.kind,
        s.sent_at,
        [s.how, s.subject, s.recipient_name].join(' '),
        home + '/documents?tab=sent',
      )
    gaps.push(
      'Sent records cover single-job metadata only. Multi-job copies and contents were not searched.',
    )
  }
  const index = []
  if (selected('drive')) index.push(['jobs_ledger_id', [id]])
  if (selected('bids')) {
    const bids = new Map()
    const cols =
      'id,bid_number,project_name,address,bid_date_sent,outcome,bid_value'
    if (job.bid_id)
      for (const b of await read('bids', cols, [eq('id', job.bid_id)]))
        bids.set(b.id, b)
    const payers = uniq([job.customer_id, job.gc_customer_id])
    if (payers.length && job.job_address)
      for (const b of await read('bids', cols, [
        within('customer_id', payers),
        eq('address', job.job_address),
        eq('outcome', 'won'),
      ]))
        if (!/\b(?:zz|backtest|sample|test)\b/i.test(b.project_name))
          bids.set(b.id, b)
    for (const b of bids.values())
      add(
        'bids',
        b,
        b.project_name,
        b.bid_date_sent,
        [
          b.id === job.bid_id ? 'linked' : 'candidate',
          b.bid_number,
          b.address,
          b.outcome,
          b.bid_value,
        ].join(' '),
        home + '/bids?bidId=' + b.id,
      )
    if (bids.size) index.push(['bid_id', [...bids.keys()]])
  }
  const legalLinks = new Map()
  const exhibits = new Map()
  if (selected('legal')) {
    const links = await read('legal_matter_jobs', 'matter_id', byJob)
    const ids = uniq(links.map((l) => l.matter_id))
    if (!ids.length) gaps.push('No visible linked Legal matter.')
    if (ids.length) {
      const filter = [within('matter_id', ids), live]
      for (const m of await read('legal_matters', 'id,payer_key', [
        within('id', ids),
      ]))
        legalLinks.set(
          m.id,
          home + '/legal-desk?account=' + encodeURIComponent(m.payer_key),
        )
      for (const e of await read(
        'legal_matter_entries',
        'id,matter_id,kind,occurred_on,body',
        filter,
        'occurred_on',
        75,
      ))
        add(
          'legal event',
          e,
          e.kind,
          e.occurred_on,
          e.body,
          (legalLinks.get(e.matter_id) ?? home + '/legal-desk?') +
            '&tab=timeline',
        )
      const docs = await read(
        'legal_matter_documents',
        'id,matter_id,title,shows,added_at,dated_on',
        [...filter, eq('counsel_only', false)],
        'added_at',
        100,
      )
      for (const d of docs) exhibits.set(d.id, { doc: d })
      if (docs.length) index.push(['source_id', docs.map((d) => d.id)])
    }
  }
  let files = 0,
    indexed = 0,
    partial = 0
  for (const [field, ids] of index) {
    const filters = [
      within(field, ids),
      eq('counsel_only', false),
      { column: 'person_id', op: 'is', value: null },
    ]
    if (field === 'source_id') filters.push(eq('source', 'matter_document'))
    else filters.push({ column: 'matter_id', op: 'is', value: null })
    const cols =
      'drive_file_id,name,modified_at,text_source,pages,pages_read,source_id,matter_id'
    const inventory = await read(
      'file_index',
      cols,
      filters,
      'modified_at',
      150,
    )
    files += inventory.length
    indexed += inventory.filter((f) => f.text_source).length
    partial += inventory.filter((f) => f.pages && f.pages_read < f.pages).length
    const matches = new Set()
    if (q && inventory.length) {
      const pattern = q.replace(/[%_*\\]/g, ' ')
      if (pattern !== q)
        gaps.push('Index search normalized wildcard characters.')
      if (pattern.trim())
        for (const f of await read(
          'file_index',
          'drive_file_id',
          [
            ...filters,
            { column: 'text', op: 'ilike', value: '%' + pattern + '%' },
          ],
          'modified_at',
          150,
        ))
          matches.add(f.drive_file_id)
    }
    for (const f of inventory) {
      const match = matches.has(f.drive_file_id)
      if (field === 'source_id') {
        const linked = exhibits.get(f.source_id)
        if (linked && linked.doc.matter_id === f.matter_id)
          Object.assign(linked, { file: f, match })
        continue
      }
      const url = f.matter_id
        ? (legalLinks.get(f.matter_id) ?? home + '/legal-desk?') +
          '&tab=evidence&doc=' +
          f.source_id
        : 'https://drive.google.com/file/d/' +
          encodeURIComponent(f.drive_file_id) +
          '/view'
      add(
        'index',
        f,
        f.name,
        f.modified_at,
        match
          ? 'Matched indexed text. Open the original to verify.'
          : f.text_source || 'No indexed text',
        url,
        match,
      )
    }
  }
  for (const { doc, file, match } of exhibits.values()) {
    if (!file) files++
    add(
      'legal exhibit',
      { doc, file },
      doc.title,
      doc.added_at,
      match && !doc.shows?.toLowerCase().includes(q.toLowerCase())
        ? 'Matched indexed text. Open the exhibit to verify.'
        : doc.shows,
      (legalLinks.get(doc.matter_id) ?? home + '/legal-desk?') +
        '&tab=evidence&doc=' +
        doc.id,
      match,
    )
  }
  if (files > indexed || partial)
    gaps.push('Some files lack indexed text or have incomplete pages.')
  return {
    rows,
    coverage: {
      examined: counts,
      files,
      indexed,
      partial_pages: partial,
      matched: rows.length,
      scope:
        'Visible job records and linked sources. File matches use the index. No original documents opened.',
    },
  }
}
