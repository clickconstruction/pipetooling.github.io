import { Fragment, useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { useBuilderAskFor } from '../../hooks/useBuilderAskFor'
import { byWordWords } from '../../lib/research/builderAnswers'
import { callPressLabel } from '../../lib/research/builderCall'
import { lastCallLine, type BuilderCalls } from '../../lib/research/builderLastCall'
import { loadBuilderCalls } from '../../lib/research/builderLastCallIo'
import type { BuilderAnswersGround } from '../../lib/research/builderAnswersIo'
import {
  FILED_UNDER_MISSING,
  TIE_WORDS,
  filedOnWords,
  filedUnder,
  filedUnderWords,
  filerWords,
  filers,
  filesAs,
  filesAsWords,
  markLine,
  openElsewhere,
  openJobs,
  openJobsWords,
  ourBidsLine,
  plumbersUsed,
  plumbersUsedWords,
  profileTiles,
} from '../../lib/research/builderProfile'
import type { BuilderShare } from '../../lib/research/builderShare'
import { BUILDER_KIND_WORDS, builderName, isBuilderKind, type BuilderRow } from '../../lib/research/permitBuilders'
import { googleAskForCompany } from '../../lib/research/permitPublic'
import type { ResearchPermitRow } from '../../lib/research/permitResearch'
import { loadBuilderStanding } from '../../lib/research/permitResearchIo'
import { formatErrorMessage } from '../../utils/errorHandling'
import { ValueSentence } from '../valuesInPlace/ValuesInPlace'
import { BuilderCallCard } from './BuilderCallCard'
import { MarkPill, OursPill, StandingChip } from './BuilderPills'
import { GoogleSearchPress } from './GoogleSearchPress'
import { PermitAskFor } from './PermitAskFor'
import { FilerAlsoFiles } from './FilerAlsoFiles'

/**
 * A company's profile (punch list #465, step 2): everything the Permits tab holds about one name, on one page
 * with an address of its own. The name with its chips and the other spellings it files under, four numbers,
 * the jobs it has open now with where each stands with us, who to ask for, who it uses and us and them.
 * Us and them says whether we ever called them, from the calls logged on a lead of this name (`builderLastCall.ts`).
 *
 * It opens from a name on Builders, over every city the name files in. Its mark, its kind and its ties to a
 * customer are still set on the builder's sheet, which the page opens. The rules are `builderProfile.ts`.
 */
const muted: CSSProperties = { color: 'var(--text-muted)', fontSize: '0.78rem' }
const press: CSSProperties = { background: 'var(--surface)', color: 'var(--text)', border: '1px solid var(--border)', borderRadius: 8, padding: '6px 10px', fontSize: '0.8125rem', minHeight: 34, cursor: 'pointer', fontFamily: 'inherit' }
const card: CSSProperties = { border: '1px solid var(--border)', borderRadius: 10, background: 'var(--surface)', padding: '12px 14px' }
const heading: CSSProperties = { margin: '0 0 6px', fontSize: '0.875rem', fontWeight: 600 }
const pill: CSSProperties = { display: 'inline-block', borderRadius: 999, padding: '1px 8px', fontSize: '0.72rem', fontWeight: 600, whiteSpace: 'nowrap' }

export function PermitBuilderProfile({
  row,
  share,
  city,
  authUserId,
  todayYmd,
  isMobile,
  ground,
  readAgain,
  onBack,
  onOpenSheet,
  onCalled,
}: {
  row: BuilderRow
  share: BuilderShare
  /** The city a search for the company is held to when its row names none. */
  city: string
  authUserId: string
  todayYmd: string
  isMobile: boolean
  /** The answers on names. Null before they are read. */
  ground: BuilderAnswersGround | null
  /** Goes up when the builder's sheet kept something: the jobs and the looked-up facts read again. */
  readAgain: number
  onBack: () => void
  /** Opens the builder's sheet, where its mark, its kind and its ties are set. */
  onOpenSheet: () => void
  /** A call was saved: the lists behind the page read again. */
  onCalled?: () => void
}) {
  const name = builderName(row)
  const citiesKey = (row.cities && row.cities.length > 0 ? row.cities : [city]).join('|')
  const cities = useMemo(() => citiesKey.split('|'), [citiesKey])
  const [permits, setPermits] = useState<ResearchPermitRow[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tries, setTries] = useState(0)
  /** The call's screen is open (punch list #465, step 3). */
  const [calling, setCalling] = useState(false)

  const read = useCallback(() => loadBuilderStanding(cities, row.key, todayYmd), [cities, row.key, todayYmd])
  useEffect(() => {
    let live = true
    setError(null)
    read()
      .then((list) => live && setPermits(list))
      .catch((e) => live && setError(formatErrorMessage(e)))
    return () => {
      live = false
    }
  }, [read, tries, readAgain])

  const { askFor, checkingId, checkFact } = useBuilderAskFor(row.key, name, undefined, readAgain)

  // Whether we ever called them, from the leads of this name. Undefined until read, null for a reader who may not read leads.
  const [calls, setCalls] = useState<BuilderCalls | null | undefined>(undefined)
  const [callsError, setCallsError] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    setCallsError(null)
    loadBuilderCalls(name)
      .then((read) => live && setCalls(read))
      // A read after a saved call that fails keeps the line the page already drew.
      .catch((e) => live && setCallsError(formatErrorMessage(e)))
    return () => {
      live = false
    }
  }, [name, tries, readAgain])

  const jobs = useMemo(() => (permits ? openJobs(permits, todayYmd) : []), [permits, todayYmd])
  // The row is Builders' own count, which reads history too: the plumbing permits the page does not hold come from it (finding 895).
  const used = useMemo(() => plumbersUsed(permits ?? [], row), [permits, row])
  const spellings = useMemo(() => filesAsWords(filesAs(row, permits ?? [])), [row, permits])
  const people = useMemo(() => filers(permits ?? []), [permits])
  // Every spelling the page folded, with its count (punch list #465, step 6). Drawn from two spellings up.
  const folded = useMemo(() => filedUnder(row, permits ?? []), [row, permits])
  const foldedWords = filedUnderWords(folded)
  // The open permits Builders counts that are not jobs here: said on the tile and over the list (finding 895).
  const notListed = openElsewhere(row, jobs.length)
  const tiles = useMemo(() => profileTiles(row, share, jobs.length, used, notListed), [row, share, jobs.length, used, notListed])
  const tied = ground?.book.tied.get(row.key) ?? []
  const byWord = byWordWords(row)

  return (
    <div data-builder-profile={row.key} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div>
        <button type="button" onClick={onBack} style={press}>
          Back to Builders
        </button>
      </div>

      <div style={{ display: 'flex', gap: 10, alignItems: 'baseline', flexWrap: 'wrap' }}>
        <h2 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 700 }}>{name}</h2>
        <OursPill ours={share.ours} />
        {isBuilderKind(row.kind) && <span style={{ ...pill, background: 'var(--bg-blue-tint)', color: 'var(--text-blue-800)' }}>{BUILDER_KIND_WORDS[row.kind]}</span>}
        {row.mark && <MarkPill mark={row.mark} />}
        {spellings && <span style={muted}>{spellings}</span>}
        <span style={{ flex: '1 1 auto' }} />
        {permits != null && jobs.length > 0 && !calling && (
          <button type="button" onClick={() => setCalling(true)} style={{ ...press, background: '#2563eb', color: '#ffffff', border: 0, fontWeight: 600, minHeight: isMobile ? 44 : 34 }}>
            {callPressLabel(jobs.length)}
          </button>
        )}
        <button type="button" onClick={onOpenSheet} style={press}>
          Mark, kind and ties
        </button>
      </div>

      {error ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', color: 'var(--text-red-700)', fontSize: '0.875rem' }}>
          <span>{error}</span>
          <button type="button" onClick={() => setTries((n) => n + 1)} style={press}>
            Retry
          </button>
        </div>
      ) : permits == null ? (
        <div style={muted}>Reading their jobs…</div>
      ) : (
        <>
          {calling && (
            <BuilderCallCard
              name={name}
              row={row}
              jobs={jobs}
              permits={permits}
              authUserId={authUserId}
              todayYmd={todayYmd}
              isMobile={isMobile}
              onSaved={() => {
                setTries((n) => n + 1)
                onCalled?.()
              }}
              onClose={() => setCalling(false)}
            />
          )}

          <div role="group" aria-label="In numbers" style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr 1fr' : 'repeat(4, 1fr)', gap: 10 }}>
            {tiles.map((t) => (
              <div key={t.key} data-profile-tile={t.key} style={{ ...card, display: 'grid', gap: 2, alignContent: 'start' }}>
                <strong style={{ fontSize: '1.5rem', lineHeight: 1.15, fontVariantNumeric: 'tabular-nums' }}>{t.big}</strong>
                <span style={{ fontSize: '0.8125rem' }}>{t.words}</span>
                {t.more && <span style={muted}>{t.more}</span>}
              </div>
            ))}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'minmax(0, 3fr) minmax(0, 2fr)', gap: 12, alignItems: 'start' }}>
            <section aria-label="Working on now" style={card}>
              <h3 style={heading}>Working on now</h3>
              <div style={{ ...muted, marginBottom: jobs.length > 0 ? 6 : 0 }}>
                <ValueSentence text={openJobsWords(jobs, permits.length + used.elsewhere, notListed)} />
              </div>
              {jobs.map((j) => (
                <div key={j.id} data-profile-job={j.id} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', justifyContent: 'space-between', padding: '8px 0', borderTop: '1px solid var(--border)' }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: '0.875rem' }}>
                      {j.title}
                      {j.money ? ` · ${j.money}` : ''}
                    </div>
                    <div style={muted}>
                      {j.address} · {j.city} · {j.filed}
                    </div>
                  </div>
                  <StandingChip standing={j.standing} />
                </div>
              ))}
            </section>

            <div style={{ display: 'grid', gap: 12 }}>
              <section aria-label="Who to ask for" style={card}>
                <h3 style={heading}>Who to ask for</h3>
                {askFor ? (
                  <PermitAskFor name={name} city={cities[0] ?? city} lookup={askFor.lookup} unread={askFor.unread} me={authUserId} nameOf={(userId) => ground?.people.get(userId) ?? null} todayYmd={todayYmd} busyId={checkingId} onPress={(standing, verdict) => void checkFact(standing, verdict)} />
                ) : (
                  <GoogleSearchPress ask={googleAskForCompany(name, cities[0] ?? city)} words="Google the builder" />
                )}
                {people.length > 0 && (
                  <div style={{ marginTop: 10, fontSize: '0.8125rem' }}>
                    <div style={{ ...muted, fontWeight: 600 }}>Files their permits</div>
                    {people.slice(0, 3).map((f) => (
                      <div key={f.name}>
                        <ValueSentence text={filerWords(f, permits.length)} />
                        <FilerAlsoFiles filer={f.name} companyKey={row.key} readerId={authUserId} />
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section aria-label="Who they use" style={card}>
                <h3 style={heading}>Who they use</h3>
                <div style={{ fontSize: '0.8125rem' }}>
                  <ValueSentence text={plumbersUsedWords(used)} />
                  {used.tie && <strong> {TIE_WORDS[used.tie]}</strong>}
                </div>
              </section>

              <section aria-label="Us and them" style={card}>
                <h3 style={heading}>Us and them</h3>
                <div style={{ display: 'grid', gap: 4, fontSize: '0.8125rem' }}>
                  <div>
                    <ValueSentence text={ourBidsLine(row, todayYmd)} />
                  </div>
                  {byWord && <div style={muted}>{byWord}</div>}
                  {/* Each tied customer is a press to its record's Permits tab, which links back here (punch list #465, step 2). */}
                  {tied.length > 0 && (
                    <div style={muted} data-profile-tied="">
                      {byWord ? 'Their record with us: ' : 'Tied to '}
                      {tied.map((c, i) => (
                        <Fragment key={c.key}>
                          {i > 0 ? ', ' : ''}
                          {c.ids[0] ? (
                            <Link to={`/customers/${c.ids[0]}?tab=permits`} style={{ color: 'var(--text-link)' }}>
                              {c.name}
                            </Link>
                          ) : (
                            c.name
                          )}
                        </Fragment>
                      ))}
                      {byWord ? '.' : ' by a person’s word.'}
                    </div>
                  )}
                  {/* *Never called*, or the last call logged on a lead of this name (punch list #465, step 3's leftover). */}
                  {calls ? (
                    <div data-profile-last-call="">
                      <ValueSentence text={lastCallLine(calls, todayYmd, calls.last?.created_by ? (ground?.people.get(calls.last.created_by) ?? null) : null)} />
                    </div>
                  ) : (
                    callsError && <div style={muted}>Their calls could not be read: {callsError}</div>
                  )}
                  <div>
                    <ValueSentence text={markLine(row)} />
                  </div>
                </div>
              </section>

              {foldedWords && (
                <section aria-label="Filed under" style={card}>
                  <h3 style={heading}>Filed under</h3>
                  <div style={{ ...muted, marginBottom: 6 }}>
                    <ValueSentence text={foldedWords} />
                  </div>
                  <div style={{ fontSize: '0.8125rem' }}>
                    {folded.map((f) => (
                      <div key={f.name} data-profile-filed-under={f.name} style={{ display: 'flex', gap: 10, justifyContent: 'space-between', alignItems: 'baseline', padding: '5px 0', borderTop: '1px solid var(--border)' }}>
                        <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                          {f.name}
                          {f.own && <span style={muted}> · this page’s name</span>}
                        </span>
                        {/* The counts sit in a column at the right, so the eye can run down them. */}
                        <span style={{ whiteSpace: 'nowrap' }}>
                          <ValueSentence text={filedOnWords(f.permits)} />
                        </span>
                      </div>
                    ))}
                  </div>
                  <div style={{ ...muted, marginTop: 6 }}>{FILED_UNDER_MISSING}</div>
                </section>
              )}
            </div>
          </div>

          <div style={muted}>
            Their commercial building permits of the last twelve months in {cities.join(', ')}. A share is a part of the permits we hold, not of the market.
          </div>
        </>
      )}
    </div>
  )
}
