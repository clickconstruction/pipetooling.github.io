import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9031',
  date: '2026-11-29',
  title: 'Contract library: See what changed marks the words that changed inside a paragraph',
  kind: 'feature',
  highlights: [
    'A paragraph that mostly stayed the same now shows once, with the words taken out struck through and the words added underlined.',
    'The heading counts it as a paragraph changed, apart from paragraphs added and taken out.',
    'A paragraph replaced by one with other words still shows as one taken out and one added.',
  ],
}

export default note
