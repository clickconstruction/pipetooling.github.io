import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9841',
  date: '2026-12-17',
  title: 'See what each estimator has due and which bids nobody is working',
  kind: 'feature',
  highlights: [
    'Bids → Estimators lists each person’s bids to send under their name, the soonest due first, and says how far along each one is.',
    'Three counts at the top say what is due soon with no price, what is past due, and what nobody is working. Press one to see its bids.',
    'Press Pick an estimator on a bid nobody is working to give it to someone.',
  ],
  roles: ['dev', 'master_technician', 'assistant', 'controller', 'estimator', 'superintendent'],
}

export default note
