import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8860',
  date: '2026-11-29',
  title: 'Document builder: a GC can send their picks',
  kind: 'feature',
  roles: ['dev'],
  highlights: [
    'On the Sub NDA’s Share side, a new card, What a GC can do, has two choices: Look only, or Look, then send their picks. Every builder starts on Look only.',
    'With the second choice, a GC’s walk on their own page ends on a button, Send these picks, with your company’s name. Their picks set nothing.',
    'The picks land under Picks sent to you, newest first, marked New until someone opens them. Open shows where the GC put each topic.',
    'A preview and the sample page send nothing.',
  ],
}

export default note
