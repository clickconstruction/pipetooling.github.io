import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9594',
  date: '2026-12-09',
  title: 'Pricing: the no-cost figures say which rows they count',
  kind: 'fix',
  roles: ['dev', 'master_technician', 'assistant', 'controller', 'estimator'],
  highlights: [
    'While a solve is pending, the line that counts the rows with no cost now sums those same rows. It used to name the price on every row with no takeoff cost, so a bid costed by labor alone read as if its whole price were left out.',
    'The line under the margin, the Can’t be scored reason and a job’s priced margin now say rows with no takeoff cost. That is what the figure has always counted: priced rows with no materials in their cost.',
    'The rule for scoring a bid is the same as before.',
  ],
}

export default note
