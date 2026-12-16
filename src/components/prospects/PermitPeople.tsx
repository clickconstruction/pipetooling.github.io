import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react'
import { EmptyState } from '../EmptyState'
import { emptyWords, emptyWordsWithPress } from '../../lib/emptyWords'
import { formatErrorMessage } from '../../utils/errorHandling'
import {
  DEFAULT_PERSON_SORT,
  PERSON_PAGE_FOOT,
  PERSON_SORT_WORDS,
  filesForNames,
  filesForWords,
  peopleDrawnWords,
  peopleFound,
  peopleOf,
  peopleOfOurs,
  peopleOursCounts,
  personBidsWords,
  personFilesWords,
  personNamedWords,
  pressPersonSort,
  sortPeople,
  type ContactLine,
  type PersonRow,
  type PersonSort,
  type PersonSortBy,
} from '../../lib/research/builderPeople'
import { BUILDER_OURS, BUILDER_OURS_WORDS, ariaSortOf, barWidth, shareWords, sortMark, type BuilderOurs, type BuilderShare } from '../../lib/research/builderShare'
import type { BuilderRow } from '../../lib/research/permitBuilders'
import { shortDay } from '../../lib/research/permitResearch'
import { loadBuilderContacts } from '../../lib/research/permitResearchIo'
import { Money } from '../Money'
import { ValueSentence } from '../valuesInPlace/ValuesInPlace'
import { OursPill } from './BuilderPills'

/**
 * Permits, Builders, the People side (punch list #465, step 4): the same permits Builders counts, by the person
 * who filed them. The list has the Companies side's columns with *Files for* where *Their plumber* is, and a
 * press on a name opens the person's page: the companies they file for, one row a company, each a link to the
 * company's own page.
 *
 * A person's page holds only what the permits say. Nothing here looks a person up, marks one or keeps a note
 * on one. The rules are `builderPeople.ts`, and the read is `research_builder_contacts`.
 */
const muted: CSSProperties = { color: 'var(--text-muted)', fontSize: '0.78rem' }
const chip = (on: boolean): CSSProperties => ({ padding: '5px 11px', borderRadius: 999, fontSize: '0.78rem', border: `1px solid ${on ? '#2563eb' : 'var(--border)'}`, background: on ? 'var(--bg-blue-tint)' : 'var(--surface)', color: on ? 'var(--text-blue-800)' : 'var(--text)', fontWeight: on ? 600 : 400, minHeight: 32, cursor: 'pointer', fontFamily: 'inherit', whiteSpace: 'nowrap' })
const th: CSSProperties = { textAlign: 'left', fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600, padding: '8px 10px', borderBottom: '1px solid var(--border)', whiteSpace: 'nowrap' }
const td: CSSProperties = { padding: '9px 10px', borderBottom: '1px solid var(--border)', verticalAlign: 'top', fontSize: '0.8125rem' }
const num: CSSProperties = { ...td, textAlign: 'right', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }
const smallPress: CSSProperties = { background: 'var(--surface)', color: 'var(--text)', border: '1px solid var(--border)', borderRadius: 8, padding: '6px 10px', fontSize: '0.8125rem', minHeight: 34, cursor: 'pointer', fontFamily: 'inherit' }
const nameLink: CSSProperties = { background: 'transparent', border: 0, padding: 0, fontFamily: 'inherit', fontSize: 'inherit', fontWeight: 700, color: 'var(--text-link)', textAlign: 'left', cursor: 'pointer' }
const pill: CSSProperties = { display: 'inline-block', borderRadius: 999, padding: '1px 8px', fontSize: '0.72rem', fontWeight: 600, whiteSpace: 'nowrap' }

/** One share as a bar and its number, as the Companies side draws it: dark for dollars, light for permits, green for ours. */
function ShareBar({ share, longest, ours, light, label }: { share: number | null; longest: number; ours: boolean; light: boolean; label: string }) {
  const width = barWidth(share, longest)
  const background = ours ? (light ? '#86efac' : '#15803d') : light ? 'var(--border-strong)' : 'var(--text-faint)'
  return (
    <span role="img" aria-label={`${label}: ${shareWords(share)}`} style={{ whiteSpace: 'nowrap' }}>
      {width > 0 && <span aria-hidden="true" data-share-bar={light ? 'permits' : 'dollars'} style={{ display: 'inline-block', width, height: 8, borderRadius: 4, verticalAlign: 'middle', marginRight: 6, background }} />}
      <span style={share == null ? muted : { fontVariantNumeric: 'tabular-nums' }}>{shareWords(share)}</span>
    </span>
  )
}

function SortHead({ by, sort, onSort, right }: { by: PersonSortBy; sort: PersonSort; onSort: (by: PersonSortBy) => void; right?: boolean }) {
  const on = sort.by === by
  return (
    <th style={right ? { ...th, textAlign: 'right' } : th} aria-sort={ariaSortOf(sort, by)}>
      <button type="button" onClick={() => onSort(by)} style={{ background: 'transparent', border: 0, padding: 0, fontFamily: 'inherit', fontSize: 'inherit', fontWeight: on ? 700 : 600, color: on ? 'var(--text-blue-800)' : 'var(--text-muted)', cursor: 'pointer', whiteSpace: 'nowrap' }}>
        {by === 'name' ? 'Person' : PERSON_SORT_WORDS[by]}
        {sortMark(sort, by)}
      </button>
    </th>
  )
}

export function PermitPeople({
  cities,
  builders,
  shares,
  todayYmd,
  isMobile,
  personKey,
  onOpenPerson,
  onOpenCompany,
}: {
  /** The cities Builders reads at once. */
  cities: readonly string[]
  /** The Builders list, which names each company and counts our bids with it. */
  builders: readonly BuilderRow[]
  /** Each company's shares, which say whether it is ours. */
  shares: ReadonlyMap<string, BuilderShare>
  todayYmd: string
  isMobile: boolean
  /** The key of the person whose page is open, from the address. */
  personKey: string | null
  onOpenPerson: (key: string | null) => void
  /** Opens a company's own page. */
  onOpenCompany: (key: string) => void
}) {
  const [lines, setLines] = useState<ContactLine[] | null>(null)
  const [notYet, setNotYet] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [tries, setTries] = useState(0)
  const [search, setSearch] = useState('')
  const [ours, setOurs] = useState<BuilderOurs>('everyone')
  const [sort, setSort] = useState<PersonSort>(DEFAULT_PERSON_SORT)
  const citiesKey = cities.join('|')
  const read = useCallback(() => loadBuilderContacts(citiesKey.split('|')), [citiesKey])
  useEffect(() => {
    let live = true
    setError(null)
    read()
      .then((list) => {
        if (!live) return
        setNotYet(list == null)
        setLines(list ?? [])
      })
      .catch((e) => live && setError(formatErrorMessage(e)))
    return () => {
      live = false
    }
  }, [read, tries])

  const people = useMemo(() => peopleOf(lines ?? [], builders, shares), [lines, builders, shares])
  const found = useMemo(() => peopleFound(people, search), [people, search])
  const oursOf = useMemo(() => peopleOursCounts(found), [found])
  const list = useMemo(() => sortPeople(peopleOfOurs(found, ours), sort), [found, ours, sort])
  const longest = useMemo(() => list.reduce((max, p) => Math.max(max, p.dollarsShare ?? 0, p.permitsShare), 0), [list])
  const onSort = (by: PersonSortBy) => setSort((now) => pressPersonSort(now, by))
  const person = useMemo(() => (personKey ? (people.find((p) => p.key === personKey) ?? null) : null), [people, personKey])

  if (error) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', color: 'var(--text-red-700)', fontSize: '0.875rem' }}>
        <span>{error}</span>
        <button type="button" onClick={() => setTries((n) => n + 1)} style={smallPress}>
          Retry
        </button>
      </div>
    )
  }
  if (lines == null) return <div style={muted}>Reading the people on the permits…</div>
  if (notYet) return <div style={muted}>People opens once tonight’s database change is in. Nothing is lost: every permit already carries who filed it.</div>

  if (personKey) {
    if (!person) return <EmptyState main="No permit under this name in the last twelve months." next={{ label: 'Back to People', onPress: () => onOpenPerson(null) }} tail="A person has a page while a commercial building permit of the last year names them with a company." compact />
    return <PersonPage person={person} todayYmd={todayYmd} isMobile={isMobile} onBack={() => onOpenPerson(null)} onOpenCompany={onOpenCompany} />
  }

  return (
    <div data-builders-people="" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        <div role="group" aria-label="Whose work" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {BUILDER_OURS.map((o) => (
            <button key={o} type="button" aria-pressed={ours === o} onClick={() => setOurs(o)} style={chip(ours === o)}>
              {BUILDER_OURS_WORDS[o]} {oursOf[o]}
            </button>
          ))}
        </div>
        <input type="search" aria-label="Search people" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search a person or a company" style={{ flex: '1 1 200px', minWidth: 0, border: '1px solid var(--border)', borderRadius: 8, padding: '7px 11px', fontFamily: 'inherit', fontSize: '0.875rem', minHeight: 36, background: 'var(--surface)', color: 'var(--text)' }} />
        {isMobile && (
          <select aria-label="Sort by" value={sort.by} onChange={(e) => onSort(e.target.value as PersonSortBy)} style={{ border: '1px solid var(--border)', borderRadius: 8, padding: '6px 8px', fontFamily: 'inherit', fontSize: '0.8125rem', minHeight: 34, background: 'var(--surface)', color: 'var(--text)' }}>
            {(Object.keys(PERSON_SORT_WORDS) as PersonSortBy[]).map((by) => (
              <option key={by} value={by}>
                {PERSON_SORT_WORDS[by]}
              </option>
            ))}
          </select>
        )}
      </div>
      {people.length > 0 && (
        <span data-people-drawn="" style={muted}>
          <ValueSentence text={peopleDrawnWords(list.length, people.length)} />
        </span>
      )}

      {list.length === 0 ? (
        people.length === 0 ? (
          <EmptyState main="No people yet." tail="A person shows here once a commercial building permit names them with a company." compact />
        ) : (
          <EmptyState
            {...emptyWordsWithPress(emptyWords({ kind: 'filter', noun: 'people', query: search }), {
              onPress: () => {
                setSearch('')
                setOurs('everyone')
              },
            })}
            compact
          />
        )
      ) : isMobile ? (
        <div style={{ border: '1px solid var(--border)', borderRadius: 10, background: 'var(--surface)', overflow: 'hidden' }}>
          {list.map((p, i) => (
            <button key={p.key} type="button" data-person={p.key} onClick={() => onOpenPerson(p.key)} style={{ display: 'grid', gap: 3, width: '100%', textAlign: 'left', padding: '11px 14px', border: 0, borderTop: i === 0 ? 0 : '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)', fontFamily: 'inherit', cursor: 'pointer' }}>
              <span style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'baseline' }}>
                <strong style={{ fontSize: '0.9375rem' }}>{p.name}</strong>
                <span style={{ flex: '0 0 auto' }}>
                  <OursPill ours={p.ours} />
                </span>
              </span>
              <span style={{ fontSize: '0.8125rem' }}>
                Files for {filesForWords(p)}
                {filesForNames(p) ? `: ${filesForNames(p)}` : ''}
              </span>
              <span style={{ fontSize: '0.8125rem' }}>
                {p.permits} {p.permits === 1 ? 'permit' : 'permits'}, {p.open} with no plumber yet
              </span>
              <span style={{ display: 'grid', gap: 2, fontSize: '0.8125rem' }}>
                <span>
                  <ShareBar share={p.dollarsShare} longest={longest} ours={p.ours} light={false} label="Share of dollars" />
                  <span style={muted}>{p.dollarsShare == null ? '' : ' of the dollars'}</span>
                </span>
                <span>
                  <ShareBar share={p.permitsShare} longest={longest} ours={p.ours} light label="Share of permits" />
                  <span style={muted}> of the permits</span>
                </span>
              </span>
              <span style={muted}>Our bids: {personBidsWords(p)}</span>
            </button>
          ))}
        </div>
      ) : (
        <div style={{ overflowX: 'auto', border: '1px solid var(--border)', borderRadius: 10, background: 'var(--surface)' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 880 }}>
            <thead>
              <tr>
                <SortHead by="name" sort={sort} onSort={onSort} />
                <SortHead by="permits" sort={sort} onSort={onSort} right />
                <SortHead by="open" sort={sort} onSort={onSort} right />
                <SortHead by="dollars" sort={sort} onSort={onSort} />
                <SortHead by="permit_share" sort={sort} onSort={onSort} />
                <SortHead by="files" sort={sort} onSort={onSort} />
                <SortHead by="bids" sort={sort} onSort={onSort} />
                <th style={th}>
                  <span style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>Ours or not</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {list.map((p) => (
                <tr key={p.key} data-person={p.key}>
                  <td style={{ ...td, minWidth: 170 }}>
                    <button type="button" onClick={() => onOpenPerson(p.key)} style={nameLink}>
                      {p.name}
                    </button>
                    <br />
                    <span style={muted}>
                      last permit {shortDay(p.lastPermitOn, todayYmd)}
                      {cities.length > 1 && p.cities.length > 0 ? ` · ${p.cities.join(', ')}` : ''}
                    </span>
                  </td>
                  <td style={num}>{p.permits}</td>
                  <td style={num} title="With no plumbing permit yet">
                    {p.open}
                  </td>
                  <td style={td}>
                    <ShareBar share={p.dollarsShare} longest={longest} ours={p.ours} light={false} label="Share of dollars" />
                    {p.declared != null && (
                      <>
                        <br />
                        <span style={muted}>
                          <Money amount={p.declared} cents={false} /> declared
                        </span>
                      </>
                    )}
                  </td>
                  <td style={td}>
                    <ShareBar share={p.permitsShare} longest={longest} ours={p.ours} light label="Share of permits" />
                  </td>
                  <td style={td}>
                    {filesForWords(p)}
                    {filesForNames(p) && (
                      <>
                        <br />
                        <span style={muted}>{filesForNames(p)}</span>
                      </>
                    )}
                  </td>
                  <td style={td}>{personBidsWords(p)}</td>
                  <td style={td}>
                    <OursPill ours={p.ours} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {people.length > 0 && <div style={muted}>A person is here when a permit names them with a company. Every count covers a year at most.</div>}
    </div>
  )
}

/** One person: the name, how many companies they file for, and one row a company. */
function PersonPage({ person, todayYmd, isMobile, onBack, onOpenCompany }: { person: PersonRow; todayYmd: string; isMobile: boolean; onBack: () => void; onOpenCompany: (key: string) => void }) {
  return (
    <div data-person-page={person.key} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div>
        <button type="button" onClick={onBack} style={smallPress}>
          Back to People
        </button>
      </div>
      <div style={{ display: 'flex', gap: 10, alignItems: 'baseline', flexWrap: 'wrap' }}>
        <h2 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 700 }}>{person.name}</h2>
        <span style={{ ...pill, background: 'var(--bg-blue-tint)', color: 'var(--text-blue-800)' }}>{personFilesWords(person)}</span>
        <span style={muted}>
          <ValueSentence text={personNamedWords(person)} />
        </span>
      </div>
      {isMobile ? (
        <div style={{ border: '1px solid var(--border)', borderRadius: 10, background: 'var(--surface)', overflow: 'hidden' }}>
          {person.companies.map((c, i) => (
            <div key={c.key} data-person-company={c.key} style={{ display: 'grid', gap: 3, padding: '11px 14px', borderTop: i === 0 ? 0 : '1px solid var(--border)' }}>
              <span style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'baseline' }}>
                <button type="button" onClick={() => onOpenCompany(c.key)} style={{ ...nameLink, fontSize: '0.9375rem', minHeight: 32 }}>
                  {c.name}
                </button>
                <span style={{ flex: '0 0 auto' }}>
                  <OursPill ours={c.ours} />
                </span>
              </span>
              <span style={{ fontSize: '0.8125rem' }}>
                {c.permits} {c.permits === 1 ? 'permit' : 'permits'}, {c.open} with no plumber yet
              </span>
              <span style={muted}>Newest {shortDay(c.lastPermitOn, todayYmd)}</span>
            </div>
          ))}
        </div>
      ) : (
        <div style={{ overflowX: 'auto', border: '1px solid var(--border)', borderRadius: 10, background: 'var(--surface)' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                <th style={th}>Files for</th>
                <th style={{ ...th, textAlign: 'right' }}>Permits</th>
                <th style={{ ...th, textAlign: 'right' }}>Open now</th>
                <th style={th}>Newest</th>
                <th style={th}>Ours?</th>
              </tr>
            </thead>
            <tbody>
              {person.companies.map((c) => (
                <tr key={c.key} data-person-company={c.key}>
                  <td style={td}>
                    <button type="button" onClick={() => onOpenCompany(c.key)} style={nameLink}>
                      {c.name}
                    </button>
                  </td>
                  <td style={num}>{c.permits}</td>
                  <td style={num} title="With no plumbing permit yet">
                    {c.open}
                  </td>
                  <td style={td}>{shortDay(c.lastPermitOn, todayYmd)}</td>
                  <td style={td}>
                    <OursPill ours={c.ours} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div style={muted}>{PERSON_PAGE_FOOT}</div>
    </div>
  )
}
