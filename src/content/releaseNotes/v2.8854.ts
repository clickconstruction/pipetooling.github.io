import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8854',
  date: '2026-11-28',
  title: 'Dashboard: Money in leaves a test payment out, as Bills sent does',
  kind: 'fix',
  highlights: [
    'A payment on a test job, or on a bill made in Stripe’s test mode, is no longer counted in Money in. It is on no day and not in the drawer.',
    'Bills sent’s By day paid already left such a payment out, so the two screens could show two figures for one day. They read one rule now.',
    'A test job is one whose name, or whose customer’s name, starts with ZZ.',
  ],
}

export default note
