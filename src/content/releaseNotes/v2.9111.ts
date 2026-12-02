import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9111',
  date: '2026-11-30',
  title: 'Secrecy papers: a paper prints the company’s legal name and who an outside paper goes to',
  kind: 'feature',
  highlights: [
    'A paper can now print the two values set on Settings, Company: our company’s legal name, and who a secrecy paper from outside the company goes to first.',
    'Add a blank offers both. A signer reads each value in its place, and the signed PDF prints what it read that day.',
    'A paper that holds one of them is not sent while the value is not set. The window names the blank and says the owner or a dev sets it on Settings, Company.',
    'One blank still has nothing to fill it: the day the base agreement was signed.',
  ],
}

export default note
