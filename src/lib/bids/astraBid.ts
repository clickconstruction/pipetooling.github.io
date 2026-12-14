export type AstraAction = 'request' | 'answer' | 'approve' | 'cancel'
export type AstraLine = {
  name: string
  count: number
  page: number
  source: string
  rate: number | null
  amount: number | null
  book: string | null
}

export type AstraBid = {
  event: string | null
  enabled: boolean
  state: 'ready' | 'queued' | 'running' | 'waiting' | 'review' | 'held' | 'stale' | 'reassigned' | 'approved' | 'cancelled'
  step?: string
  result?: { kind: 'question'; question: string } | {
    kind: 'draft'; lines: AstraLine[]; assumptions: string; exclusions: string; uncertainty: string
  } | null
}

const problems: Record<string, string> = {
  login: 'An operator needs to check the ChatGPT login on the rounds Mac.',
  plans: 'Check access and use one PDF with up to 16 pages and 12 MB.',
  changed: 'The plan file changed. Check the new sheets first.',
  model: 'The session did not finish. Ask the operator to check access and usage.',
  timeout: 'The session took more than 20 minutes.',
  invalid: 'The draft could not be verified. Check the plan set.',
}

export function astraMessage(view: AstraBid): string {
  switch (view.state) {
    case 'ready': return 'Ask for a fixture count from a single plumbing PDF. You review the result.'
    case 'queued': return view.enabled ? 'In line for the next free turn.' : 'The checker is stopped. Your place is saved.'
    case 'running': return ({
      fetching: 'Opening the plan set.',
      reading: 'Plans received. Preparing the sheets.',
      checking: 'Sheets prepared. Checking the fixtures.',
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
