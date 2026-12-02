import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9178',
  date: '2026-12-02',
  title: 'The clock: a break in one press',
  kind: 'feature',
  highlights: [
    'The Dashboard clock row has a Break press beside Clock Out. One press stops your time, with no window and nothing to type.',
    'While you are on a break the row says so, with when it began and how long it has run. Back to work starts your time again on the same job or bid, with the plan you typed at clock in.',
    'A break is a clock out and a clock in, so your hours show two entries and the time between them is off the clock. The questions at clock out still come once, at the end of the day.',
    'Break is for people who clock in and out by hand. It works with no signal like any clock press.',
  ],
}

export default note
