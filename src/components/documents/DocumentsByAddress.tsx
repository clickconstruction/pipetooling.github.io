/**
 * Documents → **Find by address…** (punch list #456, step 8). One pick of an address gathers every paper filed there,
 * under the one address: the jobs, the bids and the estimates, the signed and waiting papers, the supply invoices, the
 * photos and the painted maps, with two spellings of the place read as one. A line that waits on the reader says so
 * in amber. The page draws the press over its lists, and this view in their place while an address is picked.
 *
 * Each list keeps its own gate: a role the Agreements pill is closed to is drawn no papers, and row security decides
 * every other row.
 *
 * The rules are `lib/documents/addressGather.ts` and `lib/addresses/byAddress.ts`, the reads `addressGatherIo.ts`. The
 * window that finds the address is the one a paper's site is picked in (`PaperSitePicker`): an address a job or a bid
 * already has, never one typed new.
 */
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { addressesOnFile } from '../../lib/addresses/addressesOnFile'
import { addressScope, type AddressScope } from '../../lib/addresses/byAddress'
import type { PaperSite } from '../../lib/addresses/paperSite'
import { readAnswers } from '../../lib/addresses/placeAnswersIo'
import { FIND_BY_ADDRESS_WORDS, estimateStateWords, gatherSectionCount, gatherSections, gatherSentence, gatherWaitingSentence, type GatherLine, type GatherSection } from '../../lib/documents/addressGather'
import { AGREEMENT_STATE_COLORS, agreementsReader, canSeeAgreements } from '../../lib/documents/agreementsLedger'
import { readAddressGather } from '../../lib/documents/addressGatherIo'
import { paperPressFloor } from '../../lib/documents/agreementsPhonePress'
import { dayWithItsYear } from '../../lib/dayWithItsYear'
import { emptyWords, emptyWordsWithPress } from '../../lib/emptyWords'
import { bidSearchStatusChip } from '../../lib/jobSearchEvidence'
import { recoveryFailureFromError, type OfflineRecoveryLastError } from '../../lib/offlineRecoveryState'
import { openInExternalBrowser } from '../../lib/openInExternalBrowser'
import { openPaintedMap } from '../../lib/paintedMap/paintedMapDoor'
import { jobPickerStatusChip } from '../../lib/scheduleDispatchHub'
import { readAddresses } from '../../hooks/useAddressesOnFile'
import { useAuth } from '../../hooks/useAuth'
import { useNarrowViewport640 } from '../../hooks/useNarrowViewport640'
import { calendarYmdInAppTzFromIso, todayYmdInAppTz } from '../../utils/dateUtils'
import { EmptyState } from '../EmptyState'
import { documentsChip, documentsLinkButton, documentsQuietButton } from '../jobs/jobDocumentsStyles'
import { Money } from '../Money'
import OfflineRetryPanel from '../OfflineRetryPanel'
import { ValueSentence, WorkedOutValue } from '../valuesInPlace/ValuesInPlace'
import { PaperSitePicker } from './PaperSitePicker'

const quiet: CSSProperties = { margin: 0, color: 'var(--text-muted)', fontSize: '0.8125rem' }
const sectionHead: CSSProperties = { margin: '1rem 0 0.25rem', fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-strong)' }
const lineStyle: CSSProperties = { display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '0.15rem 0.75rem', padding: '0.55rem 0', borderBottom: '1px solid var(--border)', minWidth: 0 }

type Chip = { label: string; background: string; color: string }

/** A line's chip, in the palette its own list wears. */
function chipOf(line: GatherLine): Chip | null {
  if (line.state.kind === 'job') return jobPickerStatusChip(line.state.status)
  if (line.state.kind === 'bid') return bidSearchStatusChip(line.state.outcome, line.state.dateSent)
  if (line.state.kind === 'agreement') return { label: line.state.words, ...AGREEMENT_STATE_COLORS[line.state.tone] }
  if (line.state.kind === 'invoice') return line.state.paid ? { label: 'Paid', background: 'var(--bg-green-tint)', color: 'var(--text-green-800)' } : { label: 'Unpaid', background: 'var(--bg-muted)', color: 'var(--text-muted)' }
  if (line.state.kind === 'none') return null
  const label = estimateStateWords(line.state.status)
  if (!label) return null
  if (line.state.status === 'customer_accepted') return { label, background: 'var(--bg-green-tint)', color: 'var(--text-green-800)' }
  if (line.state.status === 'sent') return { label, background: 'var(--bg-amber-tint)', color: 'var(--text-amber-700)' }
  if (line.state.status === 'declined') return { label, background: 'var(--bg-red-tint)', color: 'var(--text-red-700)' }
  return { label, background: 'var(--bg-muted)', color: 'var(--text-muted)' }
}

/** The press over the page's lists. It opens the window that finds an address on file. */
/**
 * `hidden` draws no press of its own: on the Agreements tab the press stands in the tab's header, an icon on its bar
 * at a desk and a line under **More** on a phone, and that press opens this picker by raising `openKey`.
 */
export function FindByAddressPress({ onPick, hidden = false, openKey = 0 }: { onPick: (site: PaperSite | null) => void; hidden?: boolean; openKey?: number }) {
  const [picking, setPicking] = useState(false)
  const phone = useNarrowViewport640()
  const lastKey = useRef(openKey)
  useEffect(() => {
    if (openKey !== lastKey.current) setPicking(true)
    lastKey.current = openKey
  }, [openKey])
  return (
    <div style={hidden ? undefined : { marginBottom: '0.75rem' }}>
      {hidden ? null : (
        <button type="button" data-testid="documents-find-by-address" style={{ ...documentsQuietButton, ...paperPressFloor(phone) }} onClick={() => setPicking(true)}>
          {FIND_BY_ADDRESS_WORDS.find}
        </button>
      )}
      {picking ? (
        <PaperSitePicker
          busy={false}
          onPick={(site) => {
            setPicking(false)
            onPick(site)
          }}
          onClose={() => setPicking(false)}
          title={FIND_BY_ADDRESS_WORDS.title}
          lead={FIND_BY_ADDRESS_WORDS.lead}
          none={{ label: FIND_BY_ADDRESS_WORDS.every, hint: FIND_BY_ADDRESS_WORDS.everyHint }}
          closesOnEscape
        />
      ) : null}
    </div>
  )
}

const nameStyle: CSSProperties = { color: 'var(--text-link)', fontWeight: 600 }

/** A line's name as its press: a page of the app, a link outside it, a painted map, or plain words when it opens nothing. */
function LineName({ line }: { line: GatherLine }) {
  const door = line.door
  if (door.kind === 'page') {
    return (
      <Link to={door.to} style={nameStyle}>
        {line.title}
      </Link>
    )
  }
  if (door.kind === 'none') return <span style={{ fontWeight: 600, color: 'var(--text-strong)' }}>{line.title}</span>
  return (
    <button type="button" style={documentsLinkButton} onClick={() => (door.kind === 'link' ? openInExternalBrowser(door.href) : void openPaintedMap(door.mapId))}>
      {line.title}
    </button>
  )
}

function GatherSectionList({ section, today }: { section: GatherSection; today: string }) {
  return (
    <section data-testid={`documents-address-${section.kind}s`}>
      <h2 style={sectionHead}>
        {section.title}{' '}
        <span style={{ fontWeight: 400, color: 'var(--text-muted)', fontSize: '0.8125rem' }}>
          <WorkedOutValue>{gatherSectionCount(section)}</WorkedOutValue>
        </span>
      </h2>
      <div>
        {section.lines.map((line) => {
          const chip = chipOf(line)
          const day = dayWithItsYear(line.ymd ?? (line.at ? calendarYmdInAppTzFromIso(line.at) : ''), today)
          return (
            <div key={line.id} style={lineStyle} data-testid="documents-address-line">
              <span style={{ flex: '1 1 14rem', minWidth: 0, overflowWrap: 'anywhere' }}>
                <LineName line={line} />
                {chip ? <span style={{ ...documentsChip, background: chip.background, color: chip.color }}>{chip.label}</span> : null}
                {line.note ? <span style={{ ...quiet, marginLeft: '0.5rem' }}>{line.note}</span> : null}
                {line.waits ? (
                  <span data-testid="documents-address-waits" style={{ display: 'block', marginTop: '0.15rem', fontSize: '0.8125rem', fontWeight: 600, color: 'var(--text-amber-800)' }}>
                    {line.waits}
                  </span>
                ) : null}
                {line.writtenAs ? (
                  <span style={{ display: 'block', ...quiet }}>
                    Written as <WorkedOutValue>{line.writtenAs}</WorkedOutValue>
                  </span>
                ) : null}
              </span>
              {line.totalCents != null ? <Money amount={line.totalCents / 100} /> : null}
              {day ? (
                <span style={quiet}>
                  <WorkedOutValue>{day}</WorkedOutValue>
                </span>
              ) : null}
            </div>
          )
        })}
      </div>
    </section>
  )
}

/** What is filed at the picked address, in the place of the page's lists. */
export function DocumentsAddressGather({ site, onClear }: { site: Extract<PaperSite, { kind: 'address' }>; onClear: () => void }) {
  const [scope, setScope] = useState<AddressScope | null>(null)
  const [sections, setSections] = useState<GatherSection[] | null>(null)
  const [failure, setFailure] = useState<OfflineRecoveryLastError | null>(null)
  const [attempt, setAttempt] = useState(0)
  const phone = useNarrowViewport640()
  const { role } = useAuth()
  // Who reads the Agreements list, or nobody: a role that pill is closed to is drawn no papers.
  const reader = canSeeAgreements(role) ? agreementsReader(role) : null
  const siteKey = site.key

  useEffect(() => {
    let live = true
    setFailure(null)
    setSections(null)
    const read = async () => {
      // The answers are a help: a role that reads none, or a read that fails, gathers by the cleaned key alone.
      const [onFile, answers] = await Promise.all([readAddresses(), readAnswers().catch(() => [])])
      const found = addressScope(addressesOnFile(onFile.rows, onFile.developments), siteKey, answers)
      if (!found) return { found: null, sections: [] as GatherSection[] }
      const rows = await readAddressGather(found, reader)
      const agreements = rows.agreements && reader ? { rows: rows.agreements, reader, todayYmd: todayYmdInAppTz() } : null
      return { found, sections: gatherSections({ scope: found, jobs: rows.jobs, bids: rows.bids, estimates: rows.estimates, agreements, invoices: rows.invoices, photos: rows.photos, maps: rows.maps }) }
    }
    read().then(
      (done) => {
        if (!live) return
        setScope(done.found)
        setSections(done.sections)
      },
      (e: unknown) => {
        if (live) setFailure(recoveryFailureFromError(e, FIND_BY_ADDRESS_WORDS.failed))
      },
    )
    return () => {
      live = false
    }
  }, [siteKey, attempt, reader])

  const today = todayYmdInAppTz()
  const heading = scope ?? { address: site.address, spellings: [], development: site.development ?? null }
  return (
    <div data-testid="documents-by-address">
      <p style={{ ...quiet, display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '0.15rem 0.6rem', color: 'var(--text-strong)', fontSize: '0.9rem' }} data-testid="documents-address-heading">
        <span>
          <ValueSentence text={gatherSentence(heading)} />
        </span>
        <button type="button" style={{ ...documentsLinkButton, ...paperPressFloor(phone) }} onClick={onClear}>
          {FIND_BY_ADDRESS_WORDS.clear}
        </button>
      </p>
      {failure ? <OfflineRetryPanel failure={failure} onRetry={() => setAttempt((n) => n + 1)} surface="documents-by-address" idempotent /> : null}
      {!failure && sections == null ? <p style={{ ...quiet, marginTop: '0.6rem' }}>{FIND_BY_ADDRESS_WORDS.reading}</p> : null}
      {sections != null && sections.length === 0 ? (
        <EmptyState {...emptyWordsWithPress(emptyWords({ kind: 'data', noun: 'jobs or papers at this address', page: { label: FIND_BY_ADDRESS_WORDS.clear, tail: 'shows the lists again.' } }), { onPress: onClear })} />
      ) : null}
      {sections != null && gatherWaitingSentence(sections) ? (
        <p data-testid="documents-address-waiting" style={{ margin: '0.35rem 0 0', fontSize: '0.875rem', fontWeight: 600, color: 'var(--text-amber-800)' }}>
          <ValueSentence text={gatherWaitingSentence(sections)} />
        </p>
      ) : null}
      {(sections ?? []).map((section) => (
        <GatherSectionList key={section.kind} section={section} today={today} />
      ))}
    </div>
  )
}
