import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9578',
  date: '2026-12-08',
  title: 'Pricing: draft figures say they are drafts, and one press goes back to your price',
  kind: 'feature',
  roles: ['dev', 'master_technician', 'assistant', 'controller', 'estimator'],
  highlights: [
    "While the solver's drafts are on screen, Revenue, Profit, Margin and Multiple each say draft, with the saved figure under them as was.",
    'Discard is now named for the price it returns to, as in ↩ Back to $80,000. It drops the drafts and writes nothing. Apply says how many prices it will write.',
    "A line under the solver's controls names the saved price, its margin on your costed rows and its margin on the whole bid. Under drafts it says nothing is saved yet and names the price you started at.",
    "The open price's card keeps the saved price, with the draft beside it marked not applied. A mark on the slider shows where you started.",
  ],
}

export default note
