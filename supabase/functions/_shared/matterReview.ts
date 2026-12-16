// Read-only review of preserved archive text. A match is a lead for a reviewer.
// Never accept source grants, extracted facts, amounts or document text from the caller.
import { REPLY_MAX_CHARS } from './devMcpDoor.ts'
import type { MatterArgs, MatterContext, MatterHandler } from './matterContext.ts'

const MAX_ITEMS = 20
const MAX_PAGES = 120
const MAX_CHARS = 500_000
const MAX_HITS = 80
const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i
const record = (x: unknown): x is MatterArgs => !!x && typeof x === 'object' && !Array.isArray(x)
const str = (x: unknown) => typeof x === 'string' ? x : ''
const strings = (x: unknown): x is string[] => Array.isArray(x) && x.every(v => typeof v === 'string')
const integer = (x: unknown, min: number, max: number): x is number =>
  typeof x === 'number' && Number.isSafeInteger(x) && x >= min && x <= max

type Selection = { id: string, part_id?: string, pages?: number[] }
type Inputs = { matter_id: string, job_id?: string, ids?: string[], documents?: Selection[], q?: string, limit?: number, offset?: number }

function parseInputs(args: MatterArgs): Inputs {
  if (!uuid.test(str(args.matter_id)) || (args.job_id !== undefined && !uuid.test(str(args.job_id)))) {
    throw new Error('Provide matter_id and optional job_id as UUIDs.')
  }
  const base = {
    matter_id: str(args.matter_id).toLowerCase(),
    ...(args.job_id !== undefined && { job_id: str(args.job_id).toLowerCase() }),
  }
  if (args.ids !== undefined) {
    if (!strings(args.ids) || !integer(args.ids.length, 1, MAX_ITEMS) || args.ids.some(id => !uuid.test(id)) ||
        args.documents !== undefined || args.q !== undefined || args.offset !== undefined || args.limit !== undefined) {
      throw new Error('Use 1–20 archive ids separately from documents or search parameters.')
    }
    return { ...base, ids: args.ids.map(id => id.toLowerCase()) }
  }
  if (args.documents !== undefined) {
    if (!Array.isArray(args.documents) || !integer(args.documents.length, 1, MAX_ITEMS) ||
        args.q !== undefined || args.offset !== undefined || args.limit !== undefined) {
      throw new Error('Select 1–20 archive documents or use q, limit and offset separately.')
    }
    const documents = args.documents.map((doc: unknown): Selection => {
      if (!record(doc) || !uuid.test(str(doc.id)) ||
          Object.keys(doc).some(key => !['id', 'part_id', 'pages'].includes(key)) ||
          (doc.part_id !== undefined && (!str(doc.part_id).trim() || str(doc.part_id).length > 256)) ||
          (doc.pages !== undefined && (!doc.part_id || !Array.isArray(doc.pages) ||
            !integer(doc.pages.length, 1, MAX_PAGES) || !doc.pages.every(n => integer(n, 1, 1_000_000))))) {
        throw new Error('Each document needs an archive id, optional part_id and optional 1-based pages for that part.')
      }
      return {
        id: str(doc.id).toLowerCase(),
        ...(doc.part_id !== undefined && { part_id: str(doc.part_id) }),
        ...(Array.isArray(doc.pages) && { pages: [...new Set<number>(doc.pages)] }),
      }
    })
    return { ...base, documents }
  }
  const limit = args.limit === undefined ? 10 : args.limit
  const offset = args.offset === undefined ? 0 : args.offset
  if (!integer(limit, 1, MAX_ITEMS) || !integer(offset, 0, 2_147_483_627) ||
      (args.q !== undefined && (!str(args.q).trim() || str(args.q).length > 200))) {
    throw new Error('Use a nonempty q up to 200 characters, limit 1–20 and a nonnegative offset.')
  }
  return { ...base, ...(args.q !== undefined && { q: str(args.q).trim() }), limit, offset }
}

const terms = {
  agreement: /\b(?:agreement|subcontract|contract|purchase order)\b/i,
  parties: /\b(?:parties|between|contractor|subcontractor|owner|supplier|client)\b/i,
  revision: /\b(?:rev(?:ision)?\.?|version|dated|effective date|amendment|addendum|supersed\w*)\b/i,
  termination: /\b(?:terminat\w+|cancel\w*|default)\b/i,
  correction: /\b(?:correct\w*|cure|defect\w*|remed\w+|rework)\b/i,
  payment: /\b(?:payments?|paid|pay|retainage|invoice\w*|compensation)\b/i,
  claim_notice: /\b(?:claims?|notices?|notify|notification|disputes?)\b/i,
  incorporation: /\b(?:incorporat\w+|by reference|flow[- ]?down|prime contract|contract documents|exhibit\w*|made part of)\b/i,
  receipt: /\b(?:recei(?:pt|ved)|acknowledg\w*|delivery confirmation|signed for|proof of delivery)\b/i,
}
const bond = {
  bond: /\b(?:bond(?:s|ed)?|suretyship)\b/i,
  amendment: /\b(?:amend\w*|rider|endorsement|addend\w*|supplement\w*)\b/i,
  principal: /\bprincipal\b/i,
  surety: /\bsurety\b/i,
  obligee: /\b(?:obligee|public owner|owner)\b/i,
  claimant: /\b(?:claimant|supplier|subcontractor|contractor)\b/i,
  tier: /\b(?:tier\w*|sub[- ]?subcontractor|contracted (?:directly )?with|direct contract)\b/i,
  work_month: /\b(?:work(?:ed)? (?:months?|period|performed|during|in|from|through)|labor|furnish\w*|supplied|last work|materials? (?:delivered|provided))\b/i,
  source_date: /\b(?:dated?|effective|executed|issued|signed|on \d)\b/i,
  service: /\b(?:service|serv(?:ed|ing)|notices?|mailed|sent|recipient|certified mail|tracking|deliver\w*)\b/i,
  receipt: terms.receipt,
}
const pay = {
  application: /\b(?:pay(?:ment)? app(?:lication)?|application (?:for payment|no|number)|application(?=\s*[:#])|g70[23])\b/i,
  work_period: /\b(?:work (?:period|month)|period (?:to|ending|covered|from)|through date|billing period)\b/i,
  billing: /\b(?:bill(?:ed|ing)|invoice\w*|submitted|application date|requested|payment due)\b/i,
  approval: /\b(?:approv\w+|certifi\w+|rejected|denied)\b/i,
  disbursement: /\b(?:disburs\w+|payment sent|paid|check (?:issued|sent|no)|ach|wire[ds]?|remittance)\b/i,
  receipt: /\b(?:received|receipt|deposited|cleared|credited)\b/i,
  schedule: /\b(?:schedule of values|scheduled value|sov|line item)\b/i,
  stored: /\b(?:stor(?:ed|age)|inventory)\b/i,
  retainage: /\b(?:retainage|retention|withheld)\b/i,
  changes: /\b(?:change orders?|net change\w*|changes?|co\s*#|additions|deductions)\b/i,
  carry_forward: /\b(?:prior|previous\w*|carry[- ]?forward|carried forward|brought forward|to date|cumulative)\b/i,
}
const patterns = { reconcile_pay_apps: pay, get_public_bond_review: bond, compare_contract_terms: terms }

type Citation = { id: string, part_id: string | null, page: number | null }
type Gap = { reason: string, id?: string, part_id?: string | null, page?: number | null, field?: string }
type Hit = Citation & { line: number, column: number, excerpt: string, topics: string[], cents?: number, field?: string }
type DocumentReview = {
  id: string, job_id: string, source: string, source_id: string, sent_at: string, fidelity: string,
  digest: string, part_id: string | null, name: string, sha256: string, pages_read: (number | null)[],
  hits: Hit[], missing_topics: string[], incomplete: boolean,
}

// Only parse a single labeled dollar amount on its own line. Percentages, dates,
// multi-column OCR and ambiguous values stay visible as excerpts, never operands.
const labels: Record<string, RegExp> = {
  schedule: /^(?:total )?(?:schedule of values|scheduled value|sov|contract sum to date)$/i,
  stored: /^(?:materials? (?:presently )?stored|stored (?:materials?|inventory)|inventory)$/i,
  retainage: /^(?:total )?(?:retainage|retention)$/i,
  changes: /^(?:net )?change(?:s| orders?)(?: by change orders?| to date)?$/i,
  completed: /^total completed(?: (?:and|&) stored)? to date$/i,
  carried: /^(?:prior completed(?: and stored)?|carry[- ]?forward|carried forward|brought forward)$/i,
  earned_net: /^total earned less retainage$/i,
  previous_certificates: /^(?:less )?previous certificates for payment$/i,
  billed: /^(?:current payment due|amount (?:billed|requested)|billed|net requested)$/i,
  approved: /^(?:amount (?:approved|certified)|approved|certified)$/i,
  disbursed: /^(?:amount (?:paid|disbursed)|payment sent|paid|disbursed|actual payment)$/i,
  received: /^(?:amount received|payment received|received|receipt)$/i,
}
function money(line: string) {
  const parts = /^(?:\d+[.)]\s*)?([a-z &-]+[a-z])\s*[:=]?\s*(\(?-?(?:\$\s*)?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?\)?)$/i.exec(line)
  if (!parts) return
  const label = parts[1]!.trim()
  const field = Object.keys(labels).find(key => labels[key]!.test(label))
  const amount = parts[2]!.replace(/[,$\s]/g, '')
  if (!field || amount.startsWith('(') !== amount.endsWith(')') || amount.startsWith('(-')) return
  const cents = Math.round(Number(amount.replace(/^\(/, '-').replace(/\)$/, '')) * 100)
  if (Number.isSafeInteger(cents) && Math.abs(cents) < 1e14) return { field, cents }
}

// OCR often flattens a whole page onto one line. Center each excerpt on
// matching text and retain a column so the supporting words are visible.
function* excerpts(text: string, citation: Citation, rules: [string, RegExp][], amounts: boolean): Generator<Hit> {
  for (const [i, raw] of text.split(/\r\n?|\n/).entries()) {
    const line = raw.trim()
    if (!line) continue
    const amount = amounts && line.length < 160 ? money(line) : undefined
    const matches = rules.map(([topic, re]) => ({ topic, at: line.search(re) }))
      .filter(m => m.at >= 0).sort((a, b) => a.at - b.at)
    if (!matches.length && !amount) continue
    do {
      const start = Math.max(0, (matches[0]?.at ?? 0) - 100)
      const excerpt = line.slice(start, start + 400)
      const topics = rules.filter(([, re]) => re.test(excerpt)).map(([topic]) => topic)
      yield { ...citation, line: i + 1, column: raw.indexOf(line) + start + 1, topics, excerpt, ...amount }
      while (matches.length && matches[0]!.at < start + 350) matches.shift()
    } while (matches.length)
  }
}

const appNumber = /\b(?:pay(?:ment)? app(?:lication)?|application(?: for payment)?)\s*(?:no\.?|number|#|:)\s*[:#]?\s*(\d{1,7})\b(?![.-]\d|[-/]\w)/gi
function reconcile(docs: DocumentReview[], gaps: Gap[]) {
  const records = docs.flatMap(doc => {
    const numbers = new Set(doc.hits.flatMap(hit =>
      Array.from(hit.excerpt.matchAll(appNumber), match => Number(match[1]))))
    const amounts = doc.hits.filter(h => h.field)
    if (!numbers.size && !amounts.length && !doc.hits.some(h => h.topics.includes('application'))) return []
    const ref = { id: doc.id, part_id: doc.part_id, job_id: doc.job_id }
    if (numbers.size !== 1 || doc.incomplete) {
      gaps.push({ ...ref, reason: doc.incomplete ? 'incomplete_application' : 'missing_or_ambiguous_application_number' })
      return []
    }
    if (!amounts.length) {
      gaps.push({ ...ref, reason: 'no_labeled_amounts' })
      return []
    }
    const values: Record<string, Hit> = {}
    for (const field of Object.keys(labels)) {
      const matches = amounts.filter(h => h.field === field)
      if (matches.length === 1) values[field] = matches[0]!
      if (matches.length > 1) gaps.push({ ...ref, reason: 'ambiguous_amount', field })
    }
    const number_source = doc.hits.find(hit => hit.excerpt.match(appNumber))
    const payment_only = amounts.every(h => h.field === 'disbursed' || h.field === 'received')
    return [{ ...ref, number: [...numbers][0]!, number_source, payment_only, values }]
  }).sort((a, b) => a.job_id.localeCompare(b.job_id) || a.number - b.number)
  const applications = records.filter(r => !r.payment_only)
  const payment_records = records.filter(r => r.payment_only)
  // A remittance can cite the same number as the application. Never add copies
  // together or choose one of competing records, even if their amounts agree.
  for (const payment of payment_records) {
    const matching = applications.filter(a => a.job_id === payment.job_id && a.number === payment.number)
    if (matching.length !== 1) {
      gaps.push({ id: payment.id, part_id: payment.part_id, reason: 'payment_without_unique_application' })
    }
  }
  const comparisons: MatterArgs[] = []
  let pair_count = 0
  const differences = (a: Hit | undefined, b: Hit | undefined, check: string) => {
    if (a?.cents === undefined || b?.cents === undefined) return
    const delta_cents = b.cents - a.cents
    comparisons.push({ check, from: a, to: b, delta_cents,
      ...(check.startsWith('carry_forward') && delta_cents !== 0 && { flag: 'unexplained_carry_forward' }) })
  }
  for (const [i, current] of applications.entries()) {
    const v = current.values
    const sameNumber = (r: typeof current) => r.job_id === current.job_id && r.number === current.number
    const related = applications.filter(sameNumber).length === 1 ? payment_records.filter(sameNumber) : []
    const paymentField = (field: 'disbursed' | 'received') => {
      const candidates = [current, ...related].filter(r => r.values[field])
      if (candidates.length > 1) {
        gaps.push({ id: current.id, part_id: current.part_id, reason: 'multiple_payment_records', field })
        return
      }
      return candidates[0]?.values[field]
    }
    const disbursed = paymentField('disbursed')
    const received = paymentField('received')
    differences(v.billed, v.approved, 'billed_to_approved')
    if (v.approved) differences(v.approved, disbursed, 'approved_to_disbursed')
    else differences(v.billed, disbursed, 'billed_to_disbursed')
    differences(disbursed, received, 'disbursed_to_received')
    const prev = applications[i - 1]
    if (!prev || prev.job_id !== current.job_id) continue
    if (prev.number === current.number) {
      gaps.push({ id: current.id, part_id: current.part_id, reason: 'multiple_versions_of_application' })
      continue
    }
    if (prev.number + 1 !== current.number || [prev, current].some(app =>
      applications.filter(x => x.job_id === app.job_id && x.number === app.number).length !== 1)) {
      gaps.push({ id: current.id, part_id: current.part_id, reason: 'missing_or_ambiguous_predecessor_pair' })
      continue
    }
    pair_count++
    for (const key of ['schedule', 'changes', 'stored', 'retainage', 'completed', 'billed', 'approved', 'disbursed', 'received']) {
      differences(prev.values[key], v[key], key)
    }
    differences(prev.values.completed, v.carried, 'carry_forward_completed')
    differences(prev.values.earned_net, v.previous_certificates, 'carry_forward_certificates')
    if (!(prev.values.completed && v.carried) && !(prev.values.earned_net && v.previous_certificates)) {
      gaps.push({ id: current.id, part_id: current.part_id, reason: 'no_comparable_carry_forward' })
    }
  }
  if (!pair_count) gaps.push({ reason: 'need_successive_applications' })
  return { applications, payment_records, comparisons, pair_count, comparison_basis: 'Candidate pairs use consecutive application numbers within one job. Separate payment records use the same job and application number. Verify the contract, revisions, periods and payment records before relying on differences.' }
}

function analyze(name: keyof typeof patterns, docs: DocumentReview[], gaps: Gap[]) {
  const hits = docs.flatMap(doc => doc.hits)
  const by_topic = Object.fromEntries(Object.keys(patterns[name]).map(topic => [
    topic, hits.filter(hit => hit.topics.includes(topic)).map(({ id, part_id, page, line, column }) => ({ id, part_id, page, line, column })),
  ]))
  for (const [field, refs] of Object.entries(by_topic)) {
    if (!refs.length) gaps.push({ reason: 'no_matching_text', field })
  }
  if (name === 'reconcile_pay_apps') return { by_topic, ...reconcile(docs, gaps) }
  if (name === 'compare_contract_terms') {
    const agreements = docs.filter(d => d.hits.some(h => h.topics.some(t => t !== 'receipt')))
    if (agreements.length < 2) gaps.push({ reason: 'need_multiple_agreements_or_revisions' })
    const comparison = Object.keys(terms).map(topic => ({
      topic,
      versions: agreements.map(d => ({
        id: d.id, part_id: d.part_id, job_id: d.job_id,
        excerpts: d.hits.filter(h => h.topics.includes(topic)).map(h => ({ page: h.page, line: h.line, column: h.column, excerpt: h.excerpt })),
      })),
    }))
    return {
      by_topic, comparison,
      questions_for_counsel: [
        'Which parties signed each version and which documents or revisions were incorporated by reference?',
        'What records show actual receipt of each version and each claim notice?',
      ],
    }
  }
  // A recipient in the message envelope or a name in a clause cannot establish delivery.
  const service_records = hits.filter(hit => hit.topics.includes('service') || hit.topics.includes('receipt')).map(hit => {
    const recipient = /\b(?:recipient|(?:sent|mailed|delivered|notice|service) to|served (?:on|to)|received by)\s*[:=-]?\s+([^,;|]{1,100})/i
      .exec(hit.excerpt)?.[1]?.split(/\s+(?:on|via|by|tracking|at|dated)\s/i)[0]?.trim()
    const proof_mentioned = /\b(?:return receipt|signed for|proof of delivery|delivery confirmation|received by|delivered to)\b/i.test(hit.excerpt)
    const proof_gaps = ['verify_recipient_date_contents_and_proof']
    if (!recipient) proof_gaps.push('recipient_unclear')
    if (!proof_mentioned) proof_gaps.push('no_proof_reference_on_line')
    return { ...hit, recipient_text: recipient || null, proof_gaps }
  })
  return {
    by_topic, service_records,
    questions_for_counsel: [
      'Which bond, riders, parties, tier and work months correspond to this job?',
      'For each recipient, which notice, mailing record and proof of receipt belong together?',
    ],
  }
}

function requireScope(reply: MatterArgs) {
  if (reply.error || !strings(reply.job_ids) || !strings(reply.sources)) throw new Error('Archive scope unavailable.')
  return { jobs: new Set(reply.job_ids), sources: new Set(reply.sources) }
}

export const reviewMatter: MatterHandler = async (name, args, ctx) => {
  if (name !== 'reconcile_pay_apps' && name !== 'get_public_bond_review' && name !== 'compare_contract_terms') {
    throw new Error('Unknown matter review tool.')
  }
  const inputs = parseInputs(args)
  const { matter_id, job_id } = inputs
  const archive: MatterContext['archive'] = async (action, query) => {
    try {
      const reply = await ctx.archive(action, { ...query, matter_id })
      if (record(reply) && !reply.error && (reply.matter_id === undefined || reply.matter_id === matter_id)) return reply
    } catch { /* Never propagate internal errors or source text. */ }
    throw new Error('Archive read unavailable. Check current access and try again.')
  }
  const scope = requireScope(await archive('archive_sources', {}))
  if (job_id && !scope.jobs.has(job_id)) throw new Error('Job unavailable in this archive.')
  const gaps: Gap[] = []
  const docs: DocumentReview[] = []
  const selected = new Map<string, Selection[]>()
  let total: number | null = null
  let next_offset: number | null = null
  let archive_coverage: unknown = null
  const selections: Selection[] | undefined = inputs.documents ?? inputs.ids?.map(id => ({ id }))
  if (selections) {
    for (const doc of selections) {
      const previous = selected.get(doc.id) ?? []
      if (previous.some(p => !p.part_id || !doc.part_id || p.part_id === doc.part_id)) {
        throw new Error('Select each archive part once. Combine pages in a single selection.')
      }
      selected.set(doc.id, [...previous, doc])
    }
  } else {
    const list = await archive('get_matter_communications', { ...inputs, view: 'all' })
    if (!Array.isArray(list.items) || list.items.length > MAX_ITEMS || !integer(list.total, 0, Number.MAX_SAFE_INTEGER)) {
      throw new Error('Archive search unavailable.')
    }
    total = list.total
    archive_coverage = list.coverage ?? null
    for (const item of list.items) {
      if (!record(item) || !uuid.test(str(item.id))) throw new Error('Missing archive reference.')
      selected.set(str(item.id), [{ id: str(item.id) }])
    }
    const offset = inputs.offset ?? 0
    if (offset) gaps.push({ reason: 'earlier_items_outside_window' })
    if (offset + list.items.length < total) {
      if (list.items.length) next_offset = offset + list.items.length
      gaps.push({ reason: 'more_archive_items' })
    }
  }
  if (!scope.sources.size) gaps.push({ reason: 'no_authorized_sources' })
  if (!selected.size) gaps.push({ reason: 'no_items_in_window' })
  const rules = Object.entries(patterns[name])
  let items_read = 0
  let pages_read = 0
  let attempted = 0
  let characters = 0
  let hits = 0
  let capped = false

  const collectDocument = async (item: MatterArgs, file: MatterArgs | null, req: Selection) => {
    const id = req.id
    const part_id = file ? str(file.part_id) : null
    const ref = { id, part_id }
    const common = {
      id, job_id: str(item.job_id), source: str(item.source), source_id: str(item.source_id),
      sent_at: str(item.sent_at), digest: str(item.digest), fidelity: str(item.fidelity),
    }
    const doc: DocumentReview = {
      ...common, part_id, name: str(file ? file.name : item.subject), sha256: str(file?.sha256),
      hits: [], pages_read: [], missing_topics: [], incomplete: item.fidelity === 'truncated',
    }
    const missing = (reason: string, page: number | null = null) => {
      doc.incomplete = true
      gaps.push({ ...ref, page, reason })
    }
    if (file && !file.available && !file.content_base64) gaps.push({ ...ref, reason: 'original_bytes_unavailable' })
    const pages = Array.isArray(file?.pages) ? file.pages : []
    const count = integer(file?.page_count, 1, 1_000_000) ? file.page_count : pages.length
    const requested: (number | null)[] = req.pages ?? (count ?
      Array.from({ length: Math.min(count, MAX_PAGES) }, (_, i) => i + 1) : [null])
    if (req.pages && (!count || req.pages.filter(p => p <= count).length < count)) missing('partial_page_selection')
    if (!req.pages && count > MAX_PAGES) missing('page_limit', MAX_PAGES + 1)
    for (const page of requested) {
      if (capped || attempted >= MAX_PAGES || characters >= MAX_CHARS || hits >= MAX_HITS) {
        capped = true
        missing('review_limit', page)
        break
      }
      attempted++
      let text = ''
      if (!file) text = [str(item.subject), str(item.body)].join('\n')
      else if (page === null) {
        text = str(file.text)
        if (text) missing('unpaginated_text')
      } else if (page > count && count > 0) {
        missing('page_out_of_range', page)
        continue
      } else if (page <= pages.length) text = str(pages[page - 1])
      else {
        try {
          const result = await archive('read_evidence_page', { ...ref, page })
          if (result.page !== page || result.part_id !== part_id || result.id !== id ||
              result.source !== common.source || result.job_id !== common.job_id ||
              result.digest !== common.digest) throw new Error('Page mismatch.')
          text = str(result.text)
        } catch {
          missing('page_unavailable', page)
          continue
        }
      }
      if (!text.trim()) {
        missing('no_extracted_text', page)
        continue
      }
      if (text.length > MAX_CHARS - characters) {
        capped = true
        missing('review_limit', page)
        break
      }
      characters += text.length
      pages_read++
      doc.pages_read.push(page)
      for (const hit of excerpts(text, { ...ref, page }, rules, name === 'reconcile_pay_apps')) {
        if (hits >= MAX_HITS) {
          capped = true
          missing('review_limit', page)
          break
        }
        doc.hits.push(hit)
        hits++
      }
    }
    if (!req.pages && count > MAX_PAGES) capped = true
    doc.missing_topics = rules.map(([topic]) => topic).filter(topic => !doc.hits.some(h => h.topics.includes(topic)))
    docs.push(doc)
  }

  for (const [id, requests] of selected) {
    if (capped) {
      gaps.push({ id, reason: 'review_limit' })
      continue
    }
    const detail = await archive('get_matter_communications', { id, ...(job_id && { job_id }), view: 'all' })
    if (!Array.isArray(detail.items) || detail.items.length > 1) throw new Error('Invalid archive detail.')
    const item: unknown = detail.items[0]
    if (!item) {
      gaps.push({ id, reason: 'item_unavailable' })
      continue
    }
    if (!record(item) || item.id !== id || !scope.sources.has(str(item.source)) ||
        !scope.jobs.has(str(item.job_id)) || (job_id && item.job_id !== job_id) ||
        (item.matter_id !== undefined && item.matter_id !== matter_id)) throw new Error('Archive scope mismatch.')
    items_read++
    if (item.fidelity === 'truncated') gaps.push({ id, reason: 'truncated_source' })
    const files = Array.isArray(item.files) ? item.files.filter(record) : []
    const counts = new Map<string, number>()
    for (const file of files) {
      const key = str(file.part_id)
      counts.set(key, (counts.get(key) ?? 0) + 1)
    }
    for (const req of requests) {
      const parts: (MatterArgs | null)[] = req.part_id ? files.filter(f => f.part_id === req.part_id) : [...files]
      if (req.part_id && parts.length !== 1) {
        gaps.push({ id, part_id: req.part_id, reason: 'part_unavailable_or_ambiguous' })
        continue
      }
      if (!req.part_id && (item.body || item.subject || !parts.length)) parts.unshift(null)
      for (const file of parts) {
        const part_id = file ? str(file.part_id) : null
        const ref = { id, part_id }
        if (capped || attempted >= MAX_PAGES) {
          capped = true
          gaps.push({ ...ref, reason: 'review_limit' })
          break
        }
        if (file && (!part_id || counts.get(part_id) !== 1)) {
          gaps.push({ ...ref, reason: 'part_unavailable_or_ambiguous' })
          continue
        }
        await collectDocument(item, file, req)
      }
    }
  }
  // Recheck at the end of a multi-read review. Never release even partial
  // findings (including the search coverage) if a source or job was revoked.
  const current = requireScope(await archive('archive_sources', {}))
  if ([...scope.sources].some(s => !current.sources.has(s)) || [...scope.jobs].some(j => !current.jobs.has(j))) {
    throw new Error('Archive access changed. Repeat the review.')
  }
  const analysis = analyze(name, docs, gaps)
  const coverage = {
    total, selected_items: selected.size, items_read, pages_or_messages_read: pages_read,
    matching_excerpts: hits, capped, next_offset, archive_coverage,
    provenance: 'reviewer_supplied', provider_verified: false,
  }
  const report = {
    tool: name, inputs, documents: docs, gaps, coverage,
    review_note: 'Text matches in the selected archive only. A null page denotes a message (subject first) or unpaginated text. Verify copies, OCR, context and receipt against originals. No legal conclusions, postings, filings or notices.',
  }
  // The MCP door clips oversized JSON mid-record. Preserve the cited documents
  // first, omitting whole summaries rather than returning a broken comparison.
  const full = { ...report, ...analysis }
  const fits = (value: unknown) => JSON.stringify(value, null, 1).length <= REPLY_MAX_CHARS
  if (fits(full)) return full
  coverage.capped = true
  if (coverage.archive_coverage !== null) {
    coverage.archive_coverage = null
    gaps.push({ reason: 'archive_coverage_omitted_for_size' })
    if (fits(full)) return full
  }
  gaps.unshift({ reason: 'analysis_omitted_for_size' })
  report.review_note += ' Narrow the job, query, documents or pages for comparison.'
  if (fits(report)) return report
  gaps.unshift({ reason: 'excerpts_omitted_for_size' })
  const index = { ...report, documents: docs.map(({ id, part_id, pages_read }) => ({ id, part_id, pages_read })) }
  if (fits(index)) return index
  throw new Error('Select fewer archive items or pages for one review.')
}
