import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9836',
  date: '2026-12-17',
  title: 'See who is working on which bid this week',
  kind: 'feature',
  highlights: [
    'Bids → Estimators now has a block for each person who worked on a bid, whatever their role, with the bids and the hours of each day.',
    'A day says the time the app saw until its clock is approved, then the clock hours.',
    'Go back a week at a time, or type a bid to see who worked on it in the last 30 days.',
    'Robots and sample accounts are off the page. Press Always show… to keep a person on it.',
  ],
  roles: ['dev', 'master_technician', 'assistant', 'controller', 'estimator', 'superintendent'],
}

export default note
