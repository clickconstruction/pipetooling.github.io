export type AstraAction = 'visibility' | 'request' | 'answer' | 'approve' | 'cancel'
export type AstraCountLink = { role: 'description' | 'installation'; page: number; source: string }
export const planPriorities = ['resolve', 'cost', 'talk'] as const
export type PlanPriority = typeof planPriorities[number]
type FindingKey = 'discrepancy' | 'missing' | 'cost'
export type AstraLine = {
  links?: AstraCountLink[]
  planCheck?: Partial<Record<'comparison' | FindingKey, string>> & { priority?: Partial<Record<FindingKey, PlanPriority>> }
  name: string
  count: number
  page: number
  source: string
  rate: number | null
  amount: number | null
  book: string | null
}

export function planFindings(line?: AstraLine) {
  const check = line?.planCheck
  if (!check) return []
  const gaps = []
  if (!line?.links?.some(l => l.role === 'description')) gaps.push('description')
  if (!line?.links?.some(l => l.role === 'installation')) gaps.push('installation detail')
  const missing = check.missing || (gaps.length ? 'Verify the ' + gaps.join(' and ') + '. No page cited.' : '')
  const finding = (key: FindingKey, title: string, text = '') => {
    const priority = check.priority?.[key]
    return { key, title, text, priority: priority && planPriorities.includes(priority) ? priority : undefined }
  }
  return [
    finding('discrepancy', 'Discrepancy', check.discrepancy),
    finding('missing', 'Missing detail', missing),
    finding('cost', 'Potential extra cost', check.cost),
  ].filter(issue => issue.text).sort((a,b) => priorityRank(a.priority) - priorityRank(b.priority))
}

function priorityRank(p?: PlanPriority) {
  return p ? planPriorities.indexOf(p) : planPriorities.length
}

export function planRank(line?: AstraLine) {
  return priorityRank(planFindings(line)[0]?.priority)
}

export function matchesPriority(line: AstraLine | undefined, selected: PlanPriority | '') {
  return !selected || planFindings(line).some(f => f.priority === selected)
}

export type AstraEstimate = {
  inputSeal?: number
  scales?: string
  building: number; travel: number; total: number; hours: number; crew: number; days: number
  scheduled: boolean; miles: number; travelRate: number; basis: string; noExtras: string
  assumptions: string; exclusions: string; uncertainty: string; sealedAt: string; sheets: string[]
  items: Array<{
    plot?: string
    ref?: number
    section: 'fixture' | 'pipe' | 'fitting' | 'equipment' | 'demolition' | 'other'
    item: string; entry: string; unit: 'ea' | 'ft'; qty: number; hours: number; page: number
    method: 'counted' | 'measured' | 'modeled' | 'allowance'; match: 'direct' | 'proxy'
    rate: number; amount: number; source: string
  }>
}

// Pricing can rename and reorder rows. Only a verified one-based count reference owns its evidence.
export function countForItem(item: AstraEstimate['items'][number], lines?: AstraLine[]) {
  if (item.section !== 'fixture' || !item.ref || !Number.isInteger(item.ref) || item.ref < 1) return
  const line = lines?.[item.ref - 1]
  if (line && line.page === item.page && line.count === item.qty) return line
}

export type AstraDraft = {
  kind: 'draft'; planDigest?: string | null; estimate?: AstraEstimate; lines: AstraLine[]; assumptions: string; exclusions: string; uncertainty: string
}

export type AstraDecision = {
  event: string
  question: { kind: 'question'; question: string }
  answer: string
  by: string
  at: string
}

export type AstraBid = {
  reviewKey?: string | null
  checkpoint?: AstraDraft | null
  decisions?: AstraDecision[] | null
  event: string | null
  visibility?: 'beside' | 'later' | 'end' | null
  training?: boolean
  closed?: boolean
  enabled: boolean
  state: 'ready' | 'queued' | 'running' | 'waiting' | 'review' | 'held' | 'stale' | 'reassigned' | 'approved' | 'cancelled'
  step?: string
  canResume?: boolean
  holdDetail?: string | null
  result?: { kind: 'question'; question: string } | AstraDraft | null
}

const problems: Record<string, string> = {
  pricing: 'Check office mileage and the Robot Default travel rate before requesting a fresh bid.',
  login: 'An operator needs to check the ChatGPT login on the rounds Mac.',
  plans: 'Check access and use one PDF with up to 16 pages and 12 MB.',
  changed: 'The plan file changed. Check the new sheets first.',
  model: 'The session did not finish. Ask the operator to check access and usage.',
  timeout: 'The session took more than 20 minutes.',
  invalid: 'Astra could not verify the last draft. Ask the operator to check the rejected work.',
  interrupted: 'The worker stopped checking in. Ask the operator to check its connection before restarting.',
}

const holdChecks: Record<string,string> = {
  expired: 'The worker missed a check-in. Ask the operator to check the connection before retrying.',
  over_limit: 'This PDF exceeds 16 pages. Confirm which sheets cover the work and keep the original with the page list.',
  size: 'This PDF exceeds 12 MB. Check a smaller copy against the original sheets.',
  incomplete: 'Some pages did not render. Check the complete PDF before trying again.',
  unreadable: 'Astra could not read the PDF. Open the file and check that its pages are available.',
  render_timeout: 'Preparing the sheets took too long. Check the file with the operator.',
  mileage: 'Office mileage is missing or unreadable. Verify the site and travel distance.',
  travel_rate: 'The travel rate is missing. Ask the pricing lead to check the robot price book.',
  server: 'The server rejected this submission. Ask the operator to check the saved inputs.',
  session: 'The worker could not confirm the same session. Ask the operator to check it.',
  length: 'The takeoff was too large to save. Ask the operator to check the scope.',
  sheets: 'The sheet list could not be verified against the PDF. Check the sheet index.',
  items: 'The takeoff needs between 1 and 200 rows. Ask the operator to check the scope.',
}
const failedLine: Record<string,string> = {
  fixture: 'row format', fixture_qty:'fixture quantity', fixture_page:'PDF page', fixture_source:'fixture name or source',
  reference:'fixture or price reference', book:'price book match', page:'PDF page', mismatch:'match to the saved count',
  qty:'quantity', hours:'labor hours', omitted:'missing from the takeoff',
}
function holdMessage(detail: string) {
  if (Object.prototype.hasOwnProperty.call(holdChecks,detail)) return holdChecks[detail]
  const [field,index]=detail.split(':')
  if (!field || !index || !Object.prototype.hasOwnProperty.call(failedLine,field) || !/^[1-9][0-9]{0,2}$/.test(index) || Number(index)>200) return
  const row = field === 'omitted' ? 'Saved fixture' : field.startsWith('fixture') ? 'Rejected fixture' : 'Rejected takeoff'
  return row+' row '+index+' · '+failedLine[field]+'. Check this with the operator before retrying. No rejected price was used.'
}

export function astraMessage(view: AstraBid): string {
  if(view.closed) return 'Sent bid · For comparison only. Your worksheet stays unchanged.'
  if(view.visibility && view.state==='ready') return 'Ready for automatic pickup. No request needed.'
  if(view.visibility && view.visibility!=='beside' && ['waiting','review'].includes(view.state)) return view.state==='waiting' ? 'Astra paused on a question. The question is hidden.' : 'The draft is hidden. Your visibility choice keeps it private.'
  switch (view.state) {
    case 'ready': return 'Start with fixture counts. Astra continues to takeoff, pricing and a comparison total.'
    case 'queued': return view.enabled ? 'In line for the next free turn.' : 'The checker is stopped. Your place is saved.'
    case 'running': return ({
      fetching: 'Opening the plan set.',
      reading: 'Plans received. Preparing the sheets.',
      checking: 'Sheets prepared. Checking the fixtures.',
      takeoff: 'Checking every sheet and building the plumbing takeoff.',
      pricing: 'Applying Robot Default rates, labor hours and travel.',
      validating: 'Response received. Checking the counts and sources.',
    } as Record<string, string>)[view.step ?? ''] ?? 'Working on this bid.'
    case 'waiting': return 'Astra needs your answer before it continues.'
    case 'held': return (view.holdDetail && !view.training && (!view.visibility || view.visibility==='beside')
      ? holdMessage(view.holdDetail) : undefined) ?? problems[view.step ?? ''] ?? 'The last turn was interrupted. Check it before requesting a fresh count.'
    case 'stale': return 'The bid or its plans changed. Check the current set before starting over.'
    case 'reassigned': return 'The estimator changed. Start a new count for your own review.'
    case 'review': return 'Check the sheets before approval. Approval ends review and undo in Counts. Nothing is sent.'
    case 'approved': return 'You approved the internal draft. Approval makes no further changes to Counts.'
    case 'cancelled': return 'You stopped this request. Saved quantities stay in Counts.'
  }
}

export function astraActions(view: AstraBid): AstraAction[] {
  if(view.closed || (view.visibility && view.state==='ready')) return []
  if(view.visibility && view.visibility!=='beside') return view.training || ['approved','cancelled'].includes(view.state) ? [] : ['cancel']
  switch (view.state) {
    case 'waiting': return ['answer', 'cancel']
    case 'review': return ['approve', 'cancel']
    case 'queued':
    case 'running': return ['cancel']
    case 'held':
    case 'stale': return view.enabled ? ['request', 'cancel'] : ['cancel']
    default: return view.enabled ? ['request'] : []
  }
}
