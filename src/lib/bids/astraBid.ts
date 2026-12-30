export type AstraAction = 'visibility' | 'request' | 'answer' | 'approve' | 'cancel'
export type AstraLine = {
  name: string
  count: number
  page: number
  source: string
  rate: number | null
  amount: number | null
  book: string | null
}

export type AstraEstimate = {
  building: number; travel: number; total: number; hours: number; crew: number; days: number
  scheduled: boolean; miles: number; travelRate: number; basis: string; noExtras: string
  assumptions: string; exclusions: string; uncertainty: string; sealedAt: string; sheets: string[]
  items: Array<{
    section: 'fixture' | 'pipe' | 'fitting' | 'equipment' | 'demolition' | 'other'
    item: string; entry: string; unit: 'ea' | 'ft'; qty: number; hours: number; page: number
    method: 'counted' | 'measured' | 'modeled' | 'allowance'; match: 'direct' | 'proxy'
    rate: number; amount: number; source: string
  }>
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
    case 'held': return problems[view.step ?? ''] ?? 'The last turn was interrupted. Check it before requesting a fresh count.'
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
