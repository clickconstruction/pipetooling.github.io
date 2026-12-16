import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9647',
  date: '2026-12-09',
  title: 'Parts book: the office can set its own low mark on a part',
  kind: 'feature',
  highlights: [
    'A part’s window in the parts book has a new field, Low on site at (punch list #503). Type a count there on a part the pace gets wrong.',
    'A part with a mark is low on every site at or under that count, however fast or slow the site uses it.',
    'Blank means no mark, and nobody is asked for one. The app still calls a part low from how fast a site uses it.',
    'The Running low lists do not read the mark yet. When they do, every seat will read it, a helper and a subcontractor included.',
  ],
}

export default note
