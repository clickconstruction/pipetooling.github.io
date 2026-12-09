import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9574',
  date: '2026-12-08',
  title: "Pricing: the solver's margin box moves the figures on every step",
  kind: 'fix',
  roles: ['dev', 'master_technician', 'assistant', 'controller', 'estimator'],
  highlights: [
    "In the Pricing tab's solver, each press of the margin box's arrows now re-prices at once, as the slider always did. Revenue, Profit, Margin, Multiple and the total all move with it. A margin you type re-prices after a short pause, or when you press Enter.",
    "The margin box opens at the margin your costed rows are priced at now. It used to open at 45 on every bid, so the first step proposed a much lower price.",
    'The "or total" box reads the live total after every change, a price typed on a row included. A total you type stays until you solve it.',
    "Discard puts the margin box back on the bid's own margin. Nothing is saved until you press Apply, as before.",
  ],
}

export default note
