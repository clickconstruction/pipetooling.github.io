import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9517',
  date: '2026-12-08',
  title: 'Agreements: copy a link to one site’s papers',
  kind: 'feature',
  highlights: [
    'On Documents, Agreements, a picked site has a new press, Copy a link. The link holds an id made by chance and nothing of the site: no address and no name.',
    'The link opens for a person who is signed in and has the Agreements tab, with the site picked. Anyone else reads This link is not for your login, the same words for every link.',
    'A site under a secrecy paper shows nothing to a reader who has not signed its paper. The link waits, offers Open my paper, and opens once they have signed.',
    'A person who is not signed in reads Sign in to open this link on the sign-in page, and lands on the site after signing in.',
  ],
}

export default note
