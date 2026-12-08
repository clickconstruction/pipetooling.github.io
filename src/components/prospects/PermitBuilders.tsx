import { Fragment, useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { EmptyState } from '../EmptyState'
import { emptyWords, emptyWordsWithPress } from '../../lib/emptyWords'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../../lib/deadPress'
import { useToastContext } from '../../contexts/ToastContext'
import { formatErrorMessage } from '../../utils/errorHandling'
import { shortDay, type BuilderMarkValue } from '../../lib/research/permitResearch'
import {
  BUILDER_KINDS,
  BUILDER_KIND_WORDS,
  BUILDER_SHOWING_WORDS,
  builderChipCounts,
  builderCountWords,
  builderName,
  buildersShowing,
  isBuilderKind,
  markHold,
  ourBidsWords,
  plumberUsedWords,
  cityNamesPlumbers,
  type BuilderKind,
  type BuilderRow,
  type BuilderShowing,
} from '../../lib/research/permitBuilders'
import { googleAskForCompany, sitePermitLines, type SitePermit } from '../../lib/research/permitPublic'
import { historyAsk, historyDoneWords, permitsColumnWords, reachWords, recordsReach, recordsStartLine, theirPermitsTitle, type RecordsReach } from '../../lib/research/permitReach'
import { usePermitRecordsStarts } from '../../hooks/usePermitRecordsStart'
import { usePermitLookAlikes } from '../../hooks/usePermitLookAlikes'
import { useBuilderAnswers } from '../../hooks/useBuilderAnswers'
import { useBuilderNames } from '../../hooks/useBuilderNames'
import { byWordWords, openLookAlikes, throughWords, withAnsweredBids } from '../../lib/research/builderAnswers'
import { foldBuilderRows, rowOfKey } from '../../lib/research/builderNames'
import type { BuilderAnswersGround } from '../../lib/research/builderAnswersIo'
import { BuilderNameTies } from './BuilderNameTies'
import { PermitLookAlikes } from './PermitLookAlikes'
import { builderProfileHref, permitsLinkWithBuilder, permitsLinkWithLooks, permitsLinkWithPeople, permitsLinkWithPerson, readPeopleLink, readPermitsLink } from '../../lib/research/permitsLink'
import { loadBuildersOf, loadPermitsOfBuilder, markBuilder, pullPermitsBack, saveBuilder } from '../../lib/research/permitResearchIo'
import { BUILDER_OURS, BUILDER_OURS_WORDS, DEFAULT_BUILDER_SORT, ariaSortOf, barWidth, builderShares, buildersOfOurs, drawnWords, longestShare, oursCounts, pressSort, recordsStartWords, shareWords, sortBuilders, sortMark, type BuilderOurs, type BuilderShare, type BuilderSort, type BuilderSortBy } from '../../lib/research/builderShare'
import { Money } from '../Money'
import { ValueSentence } from '../valuesInPlace/ValuesInPlace'
import { GoogleSearchPress } from './GoogleSearchPress'
import { PermitAskFor } from './PermitAskFor'
import { MarkPill, OursPill } from './BuilderPills'
import { PermitBuilderProfile } from './PermitBuilderProfile'
import { PermitPeople } from './PermitPeople'
import { useBuilderAskFor } from '../../hooks/useBuilderAskFor'

/**
 * Permits, Builders (punch list #302, PR 6): every name that pulled a commercial building permit
 * in the city as far back as the records go, a year at most, with our mark, how busy it is, how many of its permits have no
 * plumber yet, our bids with it and the plumber it uses. The chip *3 or more permits and never
 * bid* is who to get to know. A row opens the builder: its mark with the reason, what kind of
 * company it is, and its permits. Our bids are the customer of the same name plus the customers
 * someone tied the name to (punch list #307): the answers are read once for the list, and the
 * builder's sheet shows each tie with whose word it is and takes it back.
 *
 * Who holds the work (punch list #465, step 1): the list reads every city at once when the tab's picker says so,
 * one row a name. Each name has two bars, its share of the dollars declared and its share of the permits, green
 * for a name that is ours and grey for one that is not yet. A press on a heading sorts, and three chips narrow
 * the list to everyone, ours or not ours yet (`builderShare.ts`).
 *
 * A company's profile (punch list #465, step 2): a press on a name opens its page in place of the list, on an
 * address of its own (`builder=<key>`), and the page opens the builder's sheet for the mark, the kind and the ties.
 *
 * People (punch list #465, step 4): a switch over the list, **Companies** or **People**, rides the address
 * (`who=people`). The People side is `PermitPeople`: the same permits by the person who filed them, and a
 * person's page (`person=<key>`).
 */
const muted: CSSProperties = { color: 'var(--text-muted)', fontSize: '0.78rem' }
const chip = (on: boolean): CSSProperties => ({ padding: '5px 11px', borderRadius: 999, fontSize: '0.78rem', border: `1px solid ${on ? '#2563eb' : 'var(--border)'}`, background: on ? 'var(--bg-blue-tint)' : 'var(--surface)', color: on ? 'var(--text-blue-800)' : 'var(--text)', fontWeight: on ? 600 : 400, minHeight: 32, cursor: 'pointer', fontFamily: 'inherit', whiteSpace: 'nowrap' })
const th: CSSProperties = { textAlign: 'left', fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600, padding: '8px 10px', borderBottom: '1px solid var(--border)', whiteSpace: 'nowrap' }
const td: CSSProperties = { padding: '9px 10px', borderBottom: '1px solid var(--border)', verticalAlign: 'top', fontSize: '0.8125rem' }
const num: CSSProperties = { ...td, textAlign: 'right', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }
const smallPress: CSSProperties = { background: 'var(--surface)', color: 'var(--text)', border: '1px solid var(--border)', borderRadius: 8, padding: '6px 10px', fontSize: '0.8125rem', minHeight: 34, cursor: 'pointer', fontFamily: 'inherit' }

const SHOWING: BuilderShowing[] = ['all', 'never_bid', 'good', 'avoid', 'unmarked']

/**
 * One share as a bar and its number. The dollars' bar is the dark one and the permits' the light one, green for a
 * name that is ours and grey for one that is not. The greens are literals, as every status colour is, and the
 * greys are the theme's.
 */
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

/** A heading that sorts. The lit one says which way with its mark. */
function SortHead({ by, sort, onSort, right, children }: { by: BuilderSortBy; sort: BuilderSort; onSort: (by: BuilderSortBy) => void; right?: boolean; children: string }) {
  const on = sort.by === by
  return (
    <th style={right ? { ...th, textAlign: 'right' } : th} aria-sort={ariaSortOf(sort, by)}>
      <button type="button" onClick={() => onSort(by)} style={{ background: 'transparent', border: 0, padding: 0, fontFamily: 'inherit', fontSize: 'inherit', fontWeight: on ? 700 : 600, color: on ? 'var(--text-blue-800)' : 'var(--text-muted)', cursor: 'pointer', whiteSpace: 'nowrap' }}>
        {children}
        {sortMark(sort, by)}
      </button>
    </th>
  )
}

/** What a phone's sort picker offers, since a phone has no headings to press. */
const SORT_WORDS: Record<BuilderSortBy, string> = { dollars: 'Share of dollars', permit_share: 'Share of permits', permits: 'Permits', open: 'Open now', name: 'Name', plumber: 'Their plumber', bids: 'Our bids' }
const NO_ROWS: BuilderRow[] = []

export function PermitBuilders({ city, cities, authUserId, todayYmd, isMobile, onChanged }: { city: string; /** The cities the list reads at once: every city the pull reads, or the picker's one. The picker's one when left out. */ cities?: readonly string[]; authUserId: string; todayYmd: string; isMobile: boolean; /** A mark or a kind changed: the deck's rows carry them, so they read again. */ onChanged: () => void }) {
  const [rows, setRows] = useState<BuilderRow[] | null>(null)
  const [notYet, setNotYet] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [showing, setShowing] = useState<BuilderShowing>('all')
  const [search, setSearch] = useState('')
  const [openKey, setOpenKey] = useState<string | null>(null)
  const [ours, setOurs] = useState<BuilderOurs>('everyone')
  const [sort, setSort] = useState<BuilderSort>(DEFAULT_BUILDER_SORT)
  // One city, or every city at once (punch list #465). The list is keyed by the cities' names, so a new array of the same cities reads nothing again.
  const citiesKey = (cities && cities.length > 0 ? cities : [city]).join('|')
  const reads = useMemo(() => citiesKey.split('|'), [citiesKey])
  const everyCity = reads.length > 1
  // How far back every count here can see (punch list #307): the day the records start, or a year.
  const { showToast } = useToastContext()
  const [readBacks, setReadBacks] = useState(0)
  const [reading, setReading] = useState(false)
  const starts = usePermitRecordsStarts(reads, readBacks)
  // Over every city no one day is where the records start: the column says Permits and the line under the list names each city's day.
  const recordsStart = everyCity ? null : (starts[city] ?? null)
  const reach = useMemo(() => recordsReach(recordsStart, todayYmd), [recordsStart, todayYmd])
  // One step further back as history, while the records are short of the goal (punch list #307).
  const ask = everyCity ? null : historyAsk(city, recordsStart, todayYmd)
  const reachSays = reachWords(reach, todayYmd)
  const startLine = recordsStartLine(city, reach, todayYmd)
  const everyCityLine = useMemo(() => (everyCity ? recordsStartWords(reads.map((c) => ({ city: c, startYmd: starts[c] ?? null })), todayYmd) : null), [everyCity, reads, starts, todayYmd])

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const list = await loadBuildersOf(reads)
      setNotYet(list == null)
      setRows(list ?? [])
    } catch (e) {
      setError(formatErrorMessage(e))
    } finally {
      setLoading(false)
    }
  }, [reads])
  useEffect(() => {
    void load()
  }, [load])

  const readBack = async () => {
    if (!ask || reading) return
    setReading(true)
    try {
      const kept = await pullPermitsBack(city, ask.since, ask.until)
      showToast(historyDoneWords(kept, ask.since, todayYmd), 'success')
      setReadBacks((n) => n + 1)
      await load()
      onChanged()
    } catch (e) {
      showToast(formatErrorMessage(e), 'error')
    } finally {
      setReading(false)
    }
  }

  // The answers on names (punch list #307): a name someone tied to a customer counts that customer's bids as ours with it.
  const answers = useBuilderAnswers()
  const ground = answers.ground
  // The names a person said are one company (punch list #465, step 6): their rows are added up before anything counts them.
  const names = useBuilderNames()
  const companies = useMemo(() => foldBuilderRows(rows ?? [], names.book), [rows, names.book])
  const all = useMemo(() => (ground ? withAnsweredBids(companies, ground.book, ground.bids, todayYmd) : companies), [companies, ground, todayYmd])
  // Names that may be one of our customers (punch list #307): a chip with its count, and the list behind it.
  // The worklist is one city's: over every city the chip is not drawn, and a city picked brings it back.
  const lookAlikes = usePermitLookAlikes(city, everyCity ? NO_ROWS : all)
  // A pair answered from a builder's sheet leaves the worklist at once.
  const pairs = useMemo(() => (everyCity || lookAlikes.pairs == null ? null : ground ? openLookAlikes(lookAlikes.pairs, ground.book) : lookAlikes.pairs), [everyCity, lookAlikes.pairs, ground])
  // The chip rides the address (`looks=1`), so the Needs you line opens on it and a reload comes back to it.
  const [searchParams, setSearchParams] = useSearchParams()
  const [looking, setLooking] = useState(() => readPermitsLink(searchParams).looks)
  const showLooks = (on: boolean) => {
    setLooking(on)
    setSearchParams(permitsLinkWithLooks(searchParams, on), { replace: true })
  }
  const counts = useMemo(() => builderChipCounts(all), [all])
  // The two shares are parts of the whole list, whatever is drawn, so every name's shares add up to the whole (punch list #465).
  // A company is ours when any of its names is tied to a customer.
  const tiedKeys = useMemo(() => {
    const tied = new Set(ground ? ground.book.tied.keys() : [])
    for (const r of all) if (r.keys?.some((k) => tied.has(k))) tied.add(r.key)
    return tied
  }, [ground, all])
  const shares = useMemo(() => builderShares(all, tiedKeys), [all, tiedKeys])
  const found = useMemo(() => buildersShowing(all, showing, search), [all, showing, search])
  const oursOf = useMemo(() => oursCounts(found, shares), [found, shares])
  const list = useMemo(() => sortBuilders(buildersOfOurs(found, shares, ours), shares, sort), [found, shares, ours, sort])
  const longest = useMemo(() => longestShare(list.map((r) => shares.get(r.key)).filter((x): x is BuilderShare => x != null)), [list, shares])
  const shareOf = (r: BuilderRow): BuilderShare => shares.get(r.key) ?? { dollars: null, dollarsShare: null, permitsShare: 0, dollarsRank: null, permitsRank: 1, ours: false }
  const onSort = (by: BuilderSortBy) => setSort((now) => pressSort(now, by))
  // Where no builder's permits name a plumber the column would say one thing on every row: left out.
  const namesPlumbers = useMemo(() => cityNamesPlumbers(all), [all])
  const open = useMemo(() => all.find((r) => r.key === openKey) ?? null, [all, openKey])
  // A company's profile rides the address, so it has a link of its own and the browser's Back leaves it.
  const profileKey = readPermitsLink(searchParams).builder
  // A name a person folded into a company opens the company's page.
  const profile = useMemo(() => (profileKey ? rowOfKey(all, profileKey) : null), [all, profileKey])
  const openProfile = (key: string) => setSearchParams(permitsLinkWithBuilder(searchParams, key))
  const closeProfile = () => setSearchParams(permitsLinkWithBuilder(searchParams, null))
  const [sheetKept, setSheetKept] = useState(0)
  // The other side of the list: the same permits by the person who filed them. The side and a person's page ride the address.
  const peopleLink = readPeopleLink(searchParams)
  const whoSwitch = (
    <div role="group" aria-label="Companies or people" style={{ display: 'inline-flex', border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden', alignSelf: 'flex-start' }}>
      {([false, true] as const).map((people) => {
        const on = peopleLink.people === people
        return (
          <button key={String(people)} type="button" aria-pressed={on} onClick={() => setSearchParams(permitsLinkWithPeople(searchParams, people))} style={{ padding: '6px 14px', border: 0, borderLeft: people ? '1px solid var(--border)' : 0, background: on ? 'var(--bg-blue-tint)' : 'var(--surface)', color: on ? 'var(--text-blue-800)' : 'var(--text)', fontWeight: on ? 700 : 400, fontSize: '0.8125rem', minHeight: 34, cursor: 'pointer', fontFamily: 'inherit' }}>
            {people ? 'People' : 'Companies'}
          </button>
        )
      })}
    </div>
  )

  if (loading && rows == null) return <div style={muted}>Reading the builders…</div>
  if (error) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', color: 'var(--text-red-700)', fontSize: '0.875rem' }}>
        <span>{error}</span>
        <button type="button" onClick={() => void load()} style={smallPress}>
          Retry
        </button>
      </div>
    )
  }
  if (notYet) return <div style={muted}>Builders opens once tonight’s database change is in. Nothing is lost: every permit already carries who pulled it.</div>

  const sheet = open && (
    <BuilderSheet
      row={open}
      city={everyCity ? (open.cities?.[0] ?? city) : city}
      permitCities={everyCity ? open.cities : undefined}
      authUserId={authUserId}
      todayYmd={todayYmd}
      reach={reach}
      namesPlumbers={namesPlumbers}
      ground={ground}
      onAnswered={answers.reload}
      onLookupChecked={() => setSheetKept((n) => n + 1)}
      onClose={() => setOpenKey(null)}
      onSaved={() => {
        void load()
        onChanged()
        setSheetKept((n) => n + 1)
      }}
    />
  )

  if (profileKey) {
    return (
      <>
        {profile ? (
          <PermitBuilderProfile row={profile} share={shareOf(profile)} city={city} authUserId={authUserId} todayYmd={todayYmd} isMobile={isMobile} ground={ground} readAgain={sheetKept} rows={all} names={names} onBack={closeProfile} onOpenSheet={() => setOpenKey(profile.key)}
            onCalled={() => {
              void load()
              onChanged()
            }}
          />
        ) : (
          <EmptyState main="No permit under this name in the last twelve months." next={{ label: 'Back to Builders', onPress: closeProfile }} tail="A company has a page while a commercial building permit of the last year names it." compact />
        )}
        {sheet}
      </>
    )
  }

  if (peopleLink.people) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {!peopleLink.person && whoSwitch}
        <PermitPeople cities={reads} builders={all} shares={shares} todayYmd={todayYmd} isMobile={isMobile} personKey={peopleLink.person} onOpenPerson={(key) => setSearchParams(permitsLinkWithPerson(searchParams, key))} onOpenCompany={openProfile} />
      </div>
    )
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {whoSwitch}
      <div role="group" aria-label="Which builders" style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
        {SHOWING.map((s) => (
          <button key={s} type="button" aria-pressed={showing === s} onClick={() => setShowing(s)} style={chip(showing === s)}>
            {BUILDER_SHOWING_WORDS[s]} {counts[s]}
          </button>
        ))}
        {pairs != null && (
          <button type="button" aria-pressed={looking} onClick={() => showLooks(!looking)} style={chip(looking)}>
            Looks like a customer {pairs.length}
          </button>
        )}
        <input type="search" aria-label="Search builders" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search a builder or a plumber" style={{ flex: '1 1 200px', minWidth: 0, border: '1px solid var(--border)', borderRadius: 8, padding: '7px 11px', font: 'inherit', fontSize: '0.875rem', minHeight: 36, background: 'var(--surface)', color: 'var(--text)' }} />
      </div>

      {all.length > 0 && !(looking && pairs != null) && (
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <div role="group" aria-label="Whose work" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {BUILDER_OURS.map((o) => (
              <button key={o} type="button" aria-pressed={ours === o} onClick={() => setOurs(o)} style={chip(ours === o)}>
                {BUILDER_OURS_WORDS[o]} {oursOf[o]}
              </button>
            ))}
          </div>
          {isMobile && (
            <select aria-label="Sort by" value={sort.by} onChange={(e) => onSort(e.target.value as BuilderSortBy)} style={{ border: '1px solid var(--border)', borderRadius: 8, padding: '6px 8px', fontFamily: 'inherit', fontSize: '0.8125rem', minHeight: 34, background: 'var(--surface)', color: 'var(--text)' }}>
              {(Object.keys(SORT_WORDS) as BuilderSortBy[]).map((by) => (
                <option key={by} value={by}>
                  {SORT_WORDS[by]}
                </option>
              ))}
            </select>
          )}
          <span style={muted}>
            <ValueSentence text={drawnWords(list.length, all.length)} />
          </span>
        </div>
      )}

      {(startLine || ask) && all.length > 0 && (
        <div style={{ ...muted, background: 'var(--bg-200)', color: 'var(--text-700)', borderRadius: 8, padding: '8px 12px', display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <span style={{ flex: '1 1 260px' }}>{startLine ?? ask?.words}</span>
          {ask && (
            <button type="button" disabled={reading} onClick={() => void readBack()} style={{ ...smallPress, cursor: reading ? 'default' : 'pointer' }}>
              {reading ? ask.busy : ask.press}
            </button>
          )}
        </div>
      )}

      {answers.error && (
        <div style={{ ...muted, color: 'var(--text-red-700)' }}>
          <div>{answers.error}</div>
          <div style={muted}>Until the answers on names read, Our bids counts the same name only.</div>
        </div>
      )}

      {looking && pairs != null ? (
        <PermitLookAlikes
          pairs={pairs}
          busy={lookAlikes.busy}
          error={lookAlikes.error}
          onAnswer={(pair, tie) => {
            void lookAlikes.answer(pair, tie).then(() => {
              answers.reload()
              onChanged()
            })
          }}
        />
      ) : list.length === 0 ? (
        all.length === 0 ? (
          <EmptyState main="No builders yet." tail="A builder shows here once the next pull has read who pulled each permit." compact />
        ) : (
          <EmptyState
            {...emptyWordsWithPress(emptyWords({ kind: 'filter', noun: 'builders', query: search }), {
              onPress: () => {
                setSearch('')
                setShowing('all')
                setOurs('everyone')
              },
            })}
            compact
          />
        )
      ) : isMobile ? (
        <div style={{ border: '1px solid var(--border)', borderRadius: 10, background: 'var(--surface)', overflow: 'hidden' }}>
          {list.map((r, i) => (
            <button key={r.key} type="button" onClick={() => openProfile(r.key)} style={{ display: 'grid', gap: 3, width: '100%', textAlign: 'left', padding: '11px 14px', border: 0, borderTop: i === 0 ? 0 : '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)', font: 'inherit', cursor: 'pointer' }}>
              <span style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'baseline' }}>
                <strong style={{ fontSize: '0.9375rem' }}>{builderName(r)}</strong>
                <span style={{ display: 'inline-flex', gap: 4, flex: '0 0 auto' }}>
                  {r.mark && <MarkPill mark={r.mark} />}
                  <OursPill ours={shareOf(r).ours} />
                </span>
              </span>
              <span style={{ fontSize: '0.8125rem' }}>{builderCountWords(r, reachSays)}</span>
              <span style={{ display: 'grid', gap: 2, fontSize: '0.8125rem' }}>
                <span>
                  <ShareBar share={shareOf(r).dollarsShare} longest={longest} ours={shareOf(r).ours} light={false} label="Share of dollars" />
                  <span style={muted}>{shareOf(r).dollarsShare == null ? '' : ' of the dollars'}</span>
                </span>
                <span>
                  <ShareBar share={shareOf(r).permitsShare} longest={longest} ours={shareOf(r).ours} light label="Share of permits" />
                  <span style={muted}> of the permits</span>
                </span>
              </span>
              <span style={muted}>
                Our bids: {ourBidsWords(r)}
                {namesPlumbers ? ` · Plumber: ${plumberUsedWords(r)}` : ''}
              </span>
            </button>
          ))}
        </div>
      ) : (
        <div style={{ overflowX: 'auto', border: '1px solid var(--border)', borderRadius: 10, background: 'var(--surface)' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 880 }}>
            <thead>
              <tr>
                <SortHead by="name" sort={sort} onSort={onSort}>
                  Builder
                </SortHead>
                <SortHead by="permits" sort={sort} onSort={onSort} right>
                  {permitsColumnWords(reach, todayYmd)}
                </SortHead>
                <SortHead by="open" sort={sort} onSort={onSort} right>
                  Open now
                </SortHead>
                <SortHead by="dollars" sort={sort} onSort={onSort}>
                  Share of dollars
                </SortHead>
                <SortHead by="permit_share" sort={sort} onSort={onSort}>
                  Share of permits
                </SortHead>
                {namesPlumbers && (
                  <SortHead by="plumber" sort={sort} onSort={onSort}>
                    Their plumber
                  </SortHead>
                )}
                <SortHead by="bids" sort={sort} onSort={onSort}>
                  Our bids
                </SortHead>
                <th style={th}>
                  <span style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>Ours or not</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {list.map((r) => {
                const sh = shareOf(r)
                return (
                  <tr key={r.key}>
                    <td style={td}>
                      <button type="button" onClick={() => openProfile(r.key)} style={{ background: 'transparent', border: 0, padding: 0, fontFamily: 'inherit', fontSize: 'inherit', fontWeight: 700, color: 'var(--text-link)', textAlign: 'left', cursor: 'pointer' }}>
                        {builderName(r)}
                      </button>
                      {r.mark && (
                        <>
                          {' '}
                          <MarkPill mark={r.mark} />
                        </>
                      )}
                      <br />
                      <span style={muted}>
                        {isBuilderKind(r.kind) ? `${BUILDER_KIND_WORDS[r.kind]} · ` : ''}
                        last permit {shortDay(r.last_permit_on)}
                        {everyCity && r.cities && r.cities.length > 0 ? ` · ${r.cities.join(', ')}` : ''}
                      </span>
                    </td>
                    <td style={num}>{r.permits}</td>
                    <td style={num} title="With no plumbing permit yet">
                      {r.open}
                    </td>
                    <td style={td}>
                      <ShareBar share={sh.dollarsShare} longest={longest} ours={sh.ours} light={false} label="Share of dollars" />
                      {sh.dollars != null && (
                        <>
                          <br />
                          <span style={muted}>
                            <Money amount={sh.dollars} cents={false} /> declared
                          </span>
                        </>
                      )}
                    </td>
                    <td style={td}>
                      <ShareBar share={sh.permitsShare} longest={longest} ours={sh.ours} light label="Share of permits" />
                    </td>
                    {namesPlumbers && <td style={td}>{plumberUsedWords(r)}</td>}
                    <td style={td}>
                      {ourBidsWords(r)}
                      {throughWords(r) && (
                        <>
                          <br />
                          <span style={muted}>{throughWords(r)}</span>
                        </>
                      )}
                    </td>
                    <td style={td}>
                      <OursPill ours={sh.ours} />
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {everyCityLine && list.length > 0 && !(looking && pairs != null) && (
        <div style={muted}>
          <ValueSentence text={everyCityLine} />
        </div>
      )}

      {sheet}
    </div>
  )
}

/**
 * One builder: who to ask for, our mark with its reason, what kind of company it is, our bids with it, and its
 * permits. Market opens the same sheet from a company's row (punch list #405).
 *
 * *Ask for* (v2.8732) is the call list's own block ([`PermitAskFor`]): what a one-time lookup found about this
 * one name, read as the sheet opens and folded as the call list folds it, with **Checked**, **Wrong** and
 * **Put back** kept the same way. Until that read lands the sheet shows the Google press alone, as it did, so
 * it never says nobody looked before it knows.
 */
export function BuilderSheet({ row, city, permitCities, authUserId, todayYmd, reach, namesPlumbers, ground, onAnswered, onLookupChecked, pageLink, onClose, onSaved }: { row: BuilderRow; city: string; /** The cities the name's permits are read in, when the list read more than one. The one city when left out. */ permitCities?: readonly string[]; authUserId: string; todayYmd: string; reach: RecordsReach; /** False where no builder's permits in the city name a plumber: the sheet says nothing of one. */ namesPlumbers: boolean; /** The answers on names. Null before they are read, and before the table is on the database: the section is not drawn. */ ground: BuilderAnswersGround | null; onAnswered: () => void; /** A press on a looked-up fact was kept: a list behind the sheet reads its lookups again. */ onLookupChecked?: () => void; /** True where the sheet opens over another view, as on Market: it offers the company's page. Left out on the page itself. */ pageLink?: boolean; onClose: () => void; onSaved: () => void }) {
  const { showToast } = useToastContext()
  const name = builderName(row)
  const [mark, setMark] = useState<BuilderMarkValue | 'none'>(row.mark ?? 'none')
  const [reason, setReason] = useState(row.mark ? (row.mark_reason ?? '') : '')
  const [kind, setKind] = useState<BuilderKind | ''>(isBuilderKind(row.kind) ? row.kind : '')
  const [tried, setTried] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [permits, setPermits] = useState<SitePermit[] | null>(null)
  const permitsInKey = (permitCities ?? []).join('|')
  const permitsIn = useMemo(() => (permitsInKey === '' ? [] : permitsInKey.split('|')), [permitsInKey])

  useEffect(() => {
    let live = true
    loadPermitsOfBuilder(permitsIn.length > 1 ? permitsIn : city, row.key, todayYmd)
      .then((list) => live && setPermits(list))
      .catch(() => live && setPermits([]))
    return () => {
      live = false
    }
  }, [city, permitsIn, row.key, todayYmd])

  // What was looked up about this one name, and the presses on each fact. Null until the read lands.
  const { askFor, checkingId, checkFact } = useBuilderAskFor(row.key, name, onLookupChecked)

  const hold = markHold(mark, reason)
  const markChanged = mark !== (row.mark ?? 'none') || (mark !== 'none' && reason.trim() !== (row.mark_reason ?? '').trim())
  const kindChanged = kind !== (isBuilderKind(row.kind) ? row.kind : '')
  const dead = saving || (!markChanged && !kindChanged) || (markChanged && hold != null)
  const lines = permits ? sitePermitLines(permits, null) : []

  const save = async () => {
    setTried(true)
    if (dead) return
    setSaving(true)
    setError(null)
    try {
      if (kindChanged) await saveBuilder(row.key, name, kind === '' ? null : kind, authUserId)
      if (markChanged) await markBuilder(row.key, mark, mark === 'none' ? '' : reason, authUserId)
      showToast(markChanged ? (mark === 'none' ? `The mark on ${name} is cleared.` : `${name} is marked ${mark === 'good' ? 'Good' : 'Avoid'}.`) : `${name} is kept.`, 'success')
      onSaved()
      onClose()
    } catch (e) {
      setError(formatErrorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  const seg = (value: BuilderMarkValue | 'none', words: string, tone: 'green' | 'red' | 'grey') => {
    const on = mark === value
    return (
      <button
        type="button"
        aria-pressed={on}
        onClick={() => setMark(value)}
        style={{ padding: '8px 14px', fontSize: '0.8125rem', fontWeight: 600, minHeight: 40, border: 0, borderLeft: value === 'good' ? 0 : '1px solid var(--border)', cursor: 'pointer', fontFamily: 'inherit', background: on ? (tone === 'green' ? 'var(--bg-green-tint)' : tone === 'red' ? 'var(--bg-red-tint)' : 'var(--bg-200)') : 'var(--surface)', color: on ? (tone === 'green' ? 'var(--text-green-700)' : tone === 'red' ? 'var(--text-red-700)' : 'var(--text)') : 'var(--text-muted)' }}
      >
        {words}
      </button>
    )
  }

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 750, paddingTop: 'var(--app-top-chrome, 0px)' }} onClick={() => !saving && onClose()}>
      <div role="dialog" aria-modal="true" aria-labelledby="builder-title" style={{ background: 'var(--surface)', color: 'var(--text)', borderRadius: 12, padding: '1.25rem 1.5rem', maxWidth: 600, width: '92%', maxHeight: 'min(92vh, 100%)', overflowY: 'auto', boxShadow: '0 12px 32px rgba(0,0,0,0.18)', display: 'flex', flexDirection: 'column', gap: '1rem' }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
          <div style={{ minWidth: 0 }}>
            <div style={muted}>Builder</div>
            <h2 id="builder-title" style={{ margin: 0, fontSize: '1.1rem', fontWeight: 600 }}>
              {name}
            </h2>
            <div style={muted}>
              {builderCountWords(row, reachWords(reach, todayYmd))} · last filed {shortDay(row.last_permit_on)}
            </div>
            {pageLink && (
              <div style={{ fontSize: '0.875rem', marginTop: 4 }}>
                <Link to={builderProfileHref(row.key)} onClick={onClose} style={{ color: 'var(--text-link)' }}>
                  Everything they are working on
                </Link>
              </div>
            )}
          </div>
          <span style={{ flex: '1 1 auto' }} />
          <button type="button" aria-label="Close" onClick={onClose} disabled={saving} style={{ background: 'transparent', border: 0, color: 'var(--text-muted)', width: 36, height: 36, borderRadius: 8, fontSize: 20, lineHeight: 1, cursor: 'pointer' }}>
            ×
          </button>
        </div>

        {/* Who to ask for (v2.8732): the call list's own block, the whole width of the sheet. */}
        <section data-builder-ask-for>
          {askFor ? (
            <PermitAskFor name={name} city={city} lookup={askFor.lookup} unread={askFor.unread} me={authUserId} nameOf={(userId) => ground?.people.get(userId) ?? null} todayYmd={todayYmd} busyId={checkingId} onPress={(standing, verdict) => void checkFact(standing, verdict)} />
          ) : (
            <GoogleSearchPress ask={googleAskForCompany(name, city)} words="Google the builder" />
          )}
        </section>

        <section>
          <div style={{ fontWeight: 600, fontSize: '0.875rem', marginBottom: 6 }}>Our mark</div>
          <div role="group" aria-label="Our mark" style={{ display: 'inline-flex', border: '1px solid var(--border)', borderRadius: 10, overflow: 'hidden' }}>
            {seg('good', 'Good', 'green')}
            {seg('none', 'No mark', 'grey')}
            {seg('avoid', 'Avoid', 'red')}
          </div>
          {mark !== 'none' && (
            <div style={{ marginTop: 8 }}>
              <label htmlFor="builder-mark-why" style={{ ...muted, display: 'block', marginBottom: 3 }}>
                Why, in a line
              </label>
              <input id="builder-mark-why" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Pays on time. Sends plans early." style={{ width: '100%', boxSizing: 'border-box', border: '1px solid var(--border)', borderRadius: 8, padding: '9px 11px', font: 'inherit', fontSize: '0.9375rem', minHeight: 42, background: 'var(--surface)', color: 'var(--text)' }} />
            </div>
          )}
          <div style={{ ...muted, marginTop: 6, color: tried && markChanged && hold ? 'var(--text-red-700)' : 'var(--text-muted)' }}>
            {tried && markChanged && hold ? hold : row.mark ? `Marked ${row.mark === 'good' ? 'Good' : 'Avoid'} by ${row.mark_by_name ?? 'someone'}${row.mark_at ? ` on ${new Date(row.mark_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}` : ''}. A new mark keeps your name and today.` : 'Your name and today go on the mark. Every estimator sees it on the skim card.'}
          </div>
        </section>

        <section>
          <label htmlFor="builder-kind" style={{ fontWeight: 600, fontSize: '0.875rem', display: 'block', marginBottom: 6 }}>
            What kind of company
          </label>
          <select id="builder-kind" value={kind} onChange={(e) => setKind(e.target.value as BuilderKind | '')} style={{ border: '1px solid var(--border)', borderRadius: 8, padding: '8px 10px', font: 'inherit', background: 'var(--surface)', color: 'var(--text)', minHeight: 40 }}>
            <option value="">Not said yet</option>
            {BUILDER_KINDS.map((k) => (
              <option key={k} value={k}>
                {BUILDER_KIND_WORDS[k]}
              </option>
            ))}
          </select>
          <div style={{ ...muted, marginTop: 6 }}>Files for others is a name that pulls permits for other people. Its cards lead with the county’s owner, and it leaves the list of who to get to know.</div>
        </section>

        <section>
          <div style={{ fontWeight: 600, fontSize: '0.875rem', marginBottom: 4 }}>In our books</div>
          <div style={{ fontSize: '0.875rem' }}>
            Our bids: {ourBidsWords(row)}
            {row.last_bid_on ? `, the last on ${shortDay(row.last_bid_on)}` : ''}.{namesPlumbers ? ` Plumber they use: ${plumberUsedWords(row)}.` : ''}
          </div>
          {byWordWords(row) && <div style={{ fontSize: '0.875rem', marginTop: 2 }}>{byWordWords(row)}</div>}
          <div style={{ ...muted, marginTop: 4 }}>People and calls are kept on the lead a pursued permit makes, on its calling deck.</div>
        </section>

        {ground && <BuilderNameTies row={row} ground={ground} onAnswered={onAnswered} />}

        <section>
          <div style={{ fontWeight: 600, fontSize: '0.875rem', marginBottom: 4 }}>{theirPermitsTitle(reach, todayYmd)}</div>
          {permits == null && <div style={muted}>Reading their permits…</div>}
          {permits != null && lines.length === 0 && <div style={muted}>The feed holds none under this name’s key yet.</div>}
          {lines.length > 0 && (
            <div style={{ display: 'grid', gridTemplateColumns: '64px minmax(0, 1fr)', gap: '3px 10px', fontSize: '0.875rem', lineHeight: 1.45 }}>
              {lines.slice(0, 20).map((l) => (
                <Fragment key={l.id}>
                  <span style={muted}>{shortDay(l.day)}</span>
                  <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                    {l.what}
                    {l.where ? <span style={muted}> · {l.where}</span> : null}
                  </span>
                </Fragment>
              ))}
            </div>
          )}
          {lines.length > 20 && <div style={{ ...muted, marginTop: 4 }}>and {lines.length - 20} older ones</div>}
        </section>

        {error && <div style={{ color: 'var(--text-red-700)', fontSize: '0.875rem' }}>{error}</div>}

        <div style={{ display: 'flex', gap: 10, alignItems: 'center', borderTop: '1px solid var(--border)', paddingTop: 12, flexWrap: 'wrap' }}>
          <button type="button" onClick={() => void save()} aria-disabled={dead} style={{ background: dead ? DEAD_PRESS_FILL : '#2563eb', color: dead ? DEAD_PRESS_TEXT : '#ffffff', border: 0, borderRadius: 8, padding: '11px 16px', fontSize: '0.9375rem', fontWeight: 600, minHeight: 44, cursor: dead ? 'default' : 'pointer' }}>
            {saving ? 'Keeping…' : markChanged ? (mark === 'none' ? 'Clear the mark' : `Mark as ${mark === 'good' ? 'Good' : 'Avoid'}`) : 'Keep the kind'}
          </button>
          <span style={{ flex: '1 1 auto' }} />
          <button type="button" onClick={onClose} disabled={saving} style={smallPress}>
            Close
          </button>
        </div>
      </div>
    </div>
  )
}
