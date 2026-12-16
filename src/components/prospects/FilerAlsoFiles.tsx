import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ValueSentence } from '../valuesInPlace/ValuesInPlace'
import { alsoFilesFor, alsoFilesWords } from '../../lib/research/filerAlsoFiles'
import { personProfileHref } from '../../lib/research/permitsLink'
import type { PersonSearchRow } from '../../lib/research/personSearch'
import { loadPeopleForSearch } from '../../lib/research/personSearchIo'

/**
 * A company's profile, under a person who files its permits: *Also files for 2 other companies*, a link to
 * the person's page (punch list #465, step 4). It draws nothing for a person who files for this company
 * alone, and nothing while the people read or when they cannot be read. The people are read once a session,
 * the read the header's search already makes, so three filers on a page ask once between them.
 */
export function FilerAlsoFiles({ filer, companyKey, readerId }: { /** The person's name as the permits write it. */ filer: string; companyKey: string; readerId: string }) {
  const [people, setPeople] = useState<PersonSearchRow[] | null>(null)
  useEffect(() => {
    let live = true
    void loadPeopleForSearch(readerId).then((rows) => {
      if (live) setPeople(rows)
    })
    return () => {
      live = false
    }
  }, [readerId])

  const also = people ? alsoFilesFor(filer, companyKey, people) : null
  if (!also) return null
  return (
    <Link data-filer-also={also.key} to={personProfileHref(also.key)} title={`Opens ${filer}’s page.`} style={{ display: 'flex', width: 'fit-content', alignItems: 'center', minHeight: 32, color: 'var(--text-link)', fontSize: '0.78rem', textDecoration: 'none' }}>
      <span>
        <ValueSentence text={alsoFilesWords(also.others)} />
      </span>
    </Link>
  )
}
