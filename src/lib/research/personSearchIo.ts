/**
 * People in the header's search (punch list #465): the read. Every line the five cities' permits were filed under,
 * asked once a session through the People side's own read (`research_builder_contacts`). The function runs as the
 * reader, so their own row policies decide what comes back. No logic here: the rules are `personSearch.ts`.
 */
import { RESEARCH_CITIES } from './permitResearch'
import { loadBuilderContacts } from './permitResearchIo'
import { personSearchRows, type PersonSearchRow } from './personSearch'

let held: { reader: string; rows: Promise<PersonSearchRow[]> } | null = null

async function read(): Promise<PersonSearchRow[]> {
  return personSearchRows((await loadBuilderContacts(RESEARCH_CITIES)) ?? [])
}

/**
 * Every person the reader can see, for the header's search. Read once a session for a reader: the first ask reads,
 * and every later one is handed the same answer. Another reader on the same page reads afresh. An empty list when
 * the read fails, and a failed read is not kept, so the next time the box opens it asks again. The search box must
 * never break on this.
 */
export function loadPeopleForSearch(readerId: string): Promise<PersonSearchRow[]> {
  if (held && held.reader === readerId) return held.rows
  const mine: Promise<PersonSearchRow[]> = read().catch(() => {
    if (held && held.rows === mine) held = null
    return []
  })
  held = { reader: readerId, rows: mine }
  return mine
}

/** Forget the session's answer, for a test. */
export function forgetPeopleForSearch(): void {
  held = null
}
