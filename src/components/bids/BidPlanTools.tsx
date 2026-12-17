import { useEffect, useMemo, useState, type ReactNode } from 'react'
import type { BidWithBuilder } from '../../types/bidWithBuilder'
import type { PlanPagesState } from '../../hooks/usePlanPages'
import { usePlanQuestions } from '../../hooks/usePlanQuestions'
import { useToastContext } from '../../contexts/ToastContext'
import { answerWords, searchPlanPages, searchRead, searchTerms, setWords, sheetLabel, substrateNotes, substrateSchedules, type PlanHit, type PlanPageRow, type PlanSubstrate } from '../../lib/bids/planText'
import { COUNT_LINE, answerInvitesRfi, asksForACount, citesWords, waitingWords } from '../../lib/bids/planQuestions'
import type { PlanToolsPlace } from '../../lib/bids/planToolsPlace'
import { APP_CALENDAR_TZ } from '../../utils/dateUtils'

/** Remembered per browser: the first open shows the one-line lesson under the box. */
const FIRST_LINE_KEY = 'pipetooling_plans_panel_seen'

function clock(iso: string | null): string | null {
  if (!iso) return null
  const t = Date.parse(iso)
  if (!Number.isFinite(t)) return null
  return new Date(t).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit', timeZone: APP_CALENDAR_TZ })
}

/** What has been read of the set, in one line: its sheets and where the text came from, or why there is none. */
export function PlanSetLine({ state, substrate }: { state: PlanPagesState; substrate: PlanSubstrate | null }) {
  if (state.kind === 'ready') return <>{setWords(state.pages, substrate?.rollup?.sheet_inventory?.in_trade?.length ?? null, clock(state.readAt), state.source)}</>
  if (state.kind === 'reading') return <>{`Reading ${state.of} sheets in this browser. Page ${state.page} of ${state.of}.`}</>
  if (state.kind === 'loading') return <>Opening the set.</>
  return state.kind === 'none' ? <>{state.message}</> : null
}

/** What the page knows of one bid that the tools need: the robot's side of it, and who is asking. */
export type PlanToolsBid = {
  canWrite: boolean
  /** Who asks. */
  userId: string | null
  /** The bid's shadow is sealed (true), open (false) or there is none (null): the robot looks only once sealed or none. */
  shadowSealed: boolean | null
  /** The robot's fixtures are ready on this bid, and the last line says where. */
  fixturesReady: boolean
}

type Props = PlanToolsBid & {
  bid: BidWithBuilder
  state: PlanPagesState
  substrate: PlanSubstrate | null
  /** What is typed and which folds are open. The caller keeps it, so it outlives a panel that closes. */
  place: PlanToolsPlace
  setPlace: (next: (was: PlanToolsPlace) => PlanToolsPlace) => void
  openSheet: (page: number) => void
  /** False while the tools are drawn and not on screen. An answer reads as seen only once it is. */
  shown?: boolean
  /** The caller's own list of sheets, in place of the plain one. */
  sheets?: ReactNode
  /** Between what the search found and the folds: Human's viewer. */
  children?: ReactNode
}

/**
 * The plan tools, one set for Human's Plans panel and AI mode's Plans (punch list #517, finding 14). One box searches the
 * words on the sheets and the robot's read, and the plans answer first. The answer card names the sheets and quotes a
 * schedule row or a note, never a count of the robot's own. Under it: *Ask the robot to look*, the hits with Open
 * sheet, the sheet index, the schedules as tables, the notes with their flags and the thread of questions on the bid.
 */
export function BidPlanTools({ bid, state, substrate, place, setPlace, openSheet, canWrite, userId, shadowSealed, fixturesReady, shown = true, sheets, children }: Props) {
  const { q } = place
  const toggle = (fold: 'index' | 'schedules' | 'notes') => setPlace((was) => ({ ...was, [fold]: !was[fold] }))
  const { showToast } = useToastContext()
  // v2.5737 (PR 7): Ask the robot to look — the thread on the bid, an ask as yourself, an RFI from an answer.
  const questions = usePlanQuestions({ bidId: bid.id, enabled: shown, userId })
  const [asking, setAsking] = useState(false)
  const [countLineSeen, setCountLineSeen] = useState(() => {
    try {
      return localStorage.getItem('pipetooling_plans_count_line_seen') === '1'
    } catch {
      return false
    }
  })
  const [firstLine] = useState(() => {
    try {
      return localStorage.getItem(FIRST_LINE_KEY) !== '1'
    } catch {
      return true
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem(FIRST_LINE_KEY, '1')
    } catch {
      /* a private window shows the line every time */
    }
  }, [])
  const pages = useMemo<PlanPageRow[]>(() => (state.kind === 'ready' ? state.pages : []), [state])
  const hasText = pages.some((p) => p.has_text)
  const hits = useMemo<PlanHit[]>(() => searchPlanPages(pages, q), [pages, q])
  const read = useMemo(() => searchRead(substrate, q), [substrate, q])
  const asked = searchTerms(q).length > 0
  const answer = asked ? answerWords(q, hits, read, hasText) : null
  const notes = useMemo(() => substrateNotes(substrate), [substrate])
  const schedules = useMemo(() => substrateSchedules(substrate), [substrate])
  const pf: React.CSSProperties = { font: 'inherit', fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-strong)', background: 'none', border: 'none', borderTop: '1px solid var(--border)', padding: '0.5rem 0 0.2rem', margin: '0.5rem 0 0', width: '100%', textAlign: 'left', cursor: 'pointer', display: 'flex', gap: '0.4rem', alignItems: 'baseline' }
  const muted: React.CSSProperties = { color: 'var(--text-muted)', fontWeight: 400, fontSize: '0.74rem' }

  return (
    <>
      <input
        type="search"
        value={q}
        onChange={(e) => {
          const typed = e.target.value
          setPlace((was) => ({ ...was, q: typed }))
        }}
        placeholder="Type a word or a question"
        aria-label="Search the plans"
        style={{ font: 'inherit', fontSize: '0.92rem', padding: '0.5rem 0.7rem', border: '1px solid var(--border-strong)', borderRadius: 8, background: 'var(--bg-subtle)', color: 'var(--text-base)', width: '100%', marginTop: '0.6rem' }}
      />
      {firstLine ? <p style={{ margin: '0.25rem 0 0', fontSize: '0.74rem', color: 'var(--text-muted)' }}>Type a word or a question. The plans answer first. The robot can look after.</p> : null}

      {answer ? (
        <div data-testid="plans-answer" style={{ marginTop: '0.6rem', border: '1px solid var(--border-blue)', background: 'var(--bg-blue-tint)', borderRadius: 10, padding: '0.5rem 0.7rem', fontSize: '0.84rem', color: 'var(--text-base)' }}>
          <div style={{ fontSize: '0.64rem', fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase', color: 'var(--text-blue-800)', marginBottom: '0.2rem' }}>The plans say</div>
          {answer}
        </div>
      ) : null}

      {answer && canWrite && userId ? (
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap', marginTop: '0.4rem' }}>
          <button
            type="button"
            data-testid="plans-ask-robot"
            disabled={asking}
            onClick={() => {
              void (async () => {
                setAsking(true)
                const err = await questions.ask(q)
                setAsking(false)
                if (err) showToast(`Could not ask: ${err}`, 'error')
                else {
                  showToast('Asked. The robot looks on its next round.', 'success')
                  if (asksForACount(q) && !bid.bid_date_sent && !countLineSeen) {
                    setCountLineSeen(true)
                    try {
                      localStorage.setItem('pipetooling_plans_count_line_seen', '1')
                    } catch {
                      /* shown again next time */
                    }
                  }
                }
              })()
            }}
            style={{ font: 'inherit', fontSize: '0.8rem', fontWeight: 600, padding: '0.3rem 0.7rem', borderRadius: 6, border: 'none', background: '#2563eb', color: '#fff', cursor: 'pointer' }}
          >
            Ask the robot to look
          </button>
          <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{shadowSealed === false ? 'It answers once its own number is sealed, usually within the hour.' : 'It answers within a few minutes, citing sheets.'}</span>
        </div>
      ) : null}
      {asked && asksForACount(q) && !bid.bid_date_sent && !countLineSeen ? (
        <div data-testid="plans-count-line" style={{ marginTop: '0.4rem', border: '1px solid var(--border-amber)', background: 'var(--bg-amber-tint)', borderRadius: 10, padding: '0.45rem 0.7rem', fontSize: '0.8rem', color: 'var(--text-amber-800)' }}>
          <div style={{ fontSize: '0.62rem', fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase', marginBottom: '0.15rem' }}>Shown once</div>
          {COUNT_LINE}
        </div>
      ) : null}

      {asked && hits.length > 0 ? (
        <div data-testid="plans-hits" style={{ marginTop: '0.5rem' }}>
          {hits.slice(0, 12).map((h) => (
            <div key={h.page} style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'start', padding: '0.4rem 0', borderBottom: '1px solid var(--border)', fontSize: '0.8rem' }}>
              <span style={{ flex: '0 0 4.4rem' }}>
                <b style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: '0.76rem', color: 'var(--text-strong)' }}>{h.sheet}</b>
                {h.title ? <span style={{ display: 'block', fontSize: '0.7rem', color: 'var(--text-muted)' }}>{h.title}</span> : null}
              </span>
              {/* In a narrow column the press drops under the words instead of squeezing them. */}
              <span style={{ flex: '1 1 8rem', minWidth: 0, color: 'var(--text-700)', overflowWrap: 'anywhere' }}>
                {h.snippet}
                <span style={{ display: 'block', fontSize: '0.7rem', color: 'var(--text-muted)' }}>{h.count === 1 ? '1 hit' : `${h.count} hits`}</span>
              </span>
              <button type="button" onClick={() => openSheet(h.page)} style={{ marginLeft: 'auto', font: 'inherit', fontSize: '0.76rem', padding: '0.25rem 0.55rem', borderRadius: 4, border: '1px solid var(--border-strong)', background: 'var(--bg-subtle)', color: 'inherit', cursor: 'pointer' }}>
                Open sheet
              </button>
            </div>
          ))}
        </div>
      ) : null}

      {children}

      <button type="button" style={pf} onClick={() => toggle('index')} aria-expanded={place.index}>
        Sheet index <span style={muted}>{pages.length ? `${pages.length} sheets` : substrate?.sheets?.length ? `${substrate.sheets.length} sheets` : ''}</span>
        <span style={{ ...muted, marginLeft: 'auto' }}>{place.index ? '▾' : '▸'}</span>
      </button>
      {place.index ? sheets ?? (
        <ul style={{ margin: '0.2rem 0 0', padding: 0, listStyle: 'none', fontSize: '0.78rem', display: 'grid', gap: '0.1rem' }} data-testid="plans-index">
          {(pages.length ? pages : (substrate?.sheets ?? []).map((s, i) => ({ page: s.page ?? i + 1, sheet_no: typeof s.sheet_no === 'string' ? s.sheet_no : (s.sheet_no?.value ?? null), title: typeof s.title === 'string' ? s.title : (s.title?.value ?? null) }))).map((p) => (
            <li key={p.page} style={{ display: 'grid', gridTemplateColumns: '4.4rem 1fr auto', gap: '0.5rem' }}>
              <b style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: '0.74rem' }}>{sheetLabel(p)}</b>
              <span style={{ color: 'var(--text-700)' }}>{p.title ?? ''}</span>
              <button type="button" onClick={() => openSheet(p.page)} style={{ font: 'inherit', fontSize: '0.7rem', background: 'none', border: 'none', color: 'var(--text-link)', cursor: 'pointer', padding: 0 }}>open</button>
            </li>
          ))}
        </ul>
      ) : null}

      <button type="button" style={pf} onClick={() => toggle('schedules')} aria-expanded={place.schedules}>
        Schedules <span style={muted}>{schedules.length ? `${schedules.length}, from the robot's read` : 'none in the robot\'s read yet'}</span>
        <span style={{ ...muted, marginLeft: 'auto' }}>{place.schedules ? '▾' : '▸'}</span>
      </button>
      {place.schedules
        ? schedules.map((t, i) => (
            <div key={i} style={{ marginTop: '0.3rem', overflowX: 'auto' }} data-testid="plans-schedule">
              <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>{t.type}{t.sheet ? ` on ${t.sheet}` : ''}</div>
              <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: '0.76rem' }}>
                <thead>
                  <tr>{t.columns.map((c) => <th key={c} style={{ textAlign: 'left', padding: '2px 6px', borderBottom: '1px solid var(--border)', fontSize: '0.64rem', textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--text-muted)' }}>{c.replace(/_/g, ' ')}</th>)}</tr>
                </thead>
                <tbody>
                  {t.rows.map((r, j) => <tr key={j}>{r.map((cell, k) => <td key={k} style={{ padding: '2px 6px', borderBottom: '1px solid var(--border)', verticalAlign: 'top' }}>{cell}</td>)}</tr>)}
                </tbody>
              </table>
            </div>
          ))
        : null}

      <button type="button" style={pf} onClick={() => toggle('notes')} aria-expanded={place.notes}>
        Notes with flags <span style={muted}>{notes.length ? `${notes.filter((n) => n.flags.length).length} of ${notes.length}` : 'none in the robot\'s read yet'}</span>
        <span style={{ ...muted, marginLeft: 'auto' }}>{place.notes ? '▾' : '▸'}</span>
      </button>
      {place.notes ? (
        <ul style={{ margin: '0.2rem 0 0', padding: 0, listStyle: 'none', fontSize: '0.8rem', display: 'grid', gap: '0.2rem' }} data-testid="plans-notes">
          {notes.map((n, i) => (
            <li key={i} style={{ display: 'flex', gap: '0.5rem', alignItems: 'baseline' }}>
              <span style={{ color: 'var(--text-muted)', fontSize: '0.72rem', flex: '0 0 3.2rem' }}>{n.sheet ?? ''}</span>
              <span style={{ color: 'var(--text-700)', flex: 1 }}>{n.text}</span>
              {n.flags.map((f) => <span key={f} style={{ fontSize: '0.62rem', fontWeight: 700, letterSpacing: '0.04em', textTransform: 'uppercase', borderRadius: 4, padding: '1px 5px', background: 'var(--bg-amber-tint)', color: 'var(--text-amber-800)', whiteSpace: 'nowrap' }}>{f}</span>)}
            </li>
          ))}
        </ul>
      ) : null}

      {questions.rows.length > 0 ? (
        <div data-testid="plans-thread" style={{ marginTop: '0.7rem', borderTop: '1px solid var(--border)', paddingTop: '0.5rem' }}>
          <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-strong)', display: 'flex', gap: '0.4rem', alignItems: 'baseline' }}>
            The robot looked <span style={muted}>within a round, after its own seal, saved on the bid</span>
          </div>
          <div style={{ display: 'grid', gap: '0.5rem', marginTop: '0.4rem' }}>
            {questions.rows.map((r) => (
              <div key={r.id} style={{ display: 'grid', gap: '0.3rem' }}>
                <div style={{ justifySelf: 'end', maxWidth: '88%', background: 'var(--bg-blue-tint)', border: '1px solid var(--border-blue)', borderRadius: 10, padding: '0.4rem 0.7rem', fontSize: '0.8rem' }}>
                  <span style={{ display: 'block', fontSize: '0.68rem', color: 'var(--text-muted)' }}>{r.asked_by && r.asked_by === userId ? 'You' : 'Someone in the office'} · {waitingWords(r, shadowSealed, Date.now())}</span>
                  {r.question}
                </div>
                {r.status === 'answered' && r.answer ? (
                  <div style={{ maxWidth: '92%', background: 'var(--bg-subtle)', border: '1px solid var(--border)', borderRadius: 10, padding: '0.4rem 0.7rem', fontSize: '0.8rem' }} data-testid="plans-robot-answer">
                    <span style={{ display: 'block', fontSize: '0.68rem', color: 'var(--text-muted)' }}><b style={{ color: 'var(--text-violet-800)' }}>The robot</b>{citesWords(r.sheet_refs) ? ` · ${citesWords(r.sheet_refs)}` : ''}</span>
                    {r.answer}
                    <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginTop: '0.35rem' }}>
                      {(r.sheet_refs ?? []).slice(0, 3).map((ref) => {
                        const pg = pages.find((p) => (p.sheet_no ?? '').trim().toLowerCase() === ref.trim().toLowerCase())
                        return pg ? <button key={ref} type="button" onClick={() => openSheet(pg.page)} style={{ font: 'inherit', fontSize: '0.74rem', padding: '0.22rem 0.5rem', borderRadius: 4, border: '1px solid var(--border-strong)', background: 'var(--surface)', cursor: 'pointer' }}>Open {ref}</button> : null
                      })}
                      {r.rfi_id ? (
                        <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)', alignSelf: 'center' }}>An RFI was made of this.</span>
                      ) : canWrite && answerInvitesRfi(r.answer) ? (
                        <button
                          type="button"
                          data-testid="plans-make-rfi"
                          onClick={() => {
                            void questions.makeRfi(r).then((res) => {
                              if (res.error) showToast(`Could not make the RFI: ${res.error}`, 'error')
                              else showToast(`RFI-${res.rfiNumber ?? ''} is on the RFI tab. Send it to the GC from there.`, 'success')
                            })
                          }}
                          style={{ font: 'inherit', fontSize: '0.74rem', padding: '0.22rem 0.5rem', borderRadius: 4, border: '1px solid var(--border-strong)', background: 'var(--surface)', cursor: 'pointer' }}
                        >
                          Make this an RFI
                        </button>
                      ) : null}
                    </div>
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <p style={{ margin: '0.8rem 0 0', fontSize: '0.72rem', color: 'var(--text-muted)', borderTop: '1px solid var(--border)', paddingTop: '0.4rem' }}>
        The panel says what the plans say and where. Counts come after you send.{fixturesReady ? ' The robot\u2019s fixtures are on the Counts tab.' : ''} Everyone in the office sees this thread on the bid.
      </p>
    </>
  )
}
