import { useState, type CSSProperties } from 'react'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../../lib/deadPress'
import {
  CALL_ANSWERS,
  CALL_ANSWER_WORDS,
  CALL_MARKET_SAY,
  callFailedWords,
  callLandsWords,
  callLeadRole,
  callLeadWords,
  callMarketFailedWords,
  callMarketWords,
  callMarksMarket,
  callNoteWords,
  callRetryLabel,
  callSaveLabel,
  callSavedWords,
  callSayWords,
  callSteps,
  pressAnswer,
  runCall,
  type CallAnswers,
} from '../../lib/research/builderCall'
import { builderCallWriters } from '../../lib/research/builderCallIo'
import type { ProfileJob } from '../../lib/research/builderProfile'
import type { BuilderRow } from '../../lib/research/permitBuilders'
import { LEAD_DECK_WORDS, PERMIT_LEAD_ROLE_WORDS, leadDeck, type PermitLeadRole, type ResearchPermitRow } from '../../lib/research/permitResearch'
import { formatErrorMessage } from '../../utils/errorHandling'
import { ValueSentence } from '../valuesInPlace/ValuesInPlace'
import { StandingChip } from './BuilderPills'

/**
 * One call, every job (punch list #465, step 3): the call's screen on a company's profile. Every open job
 * is a row with four answers. One press saves one call on the company's lead and an answer on each job
 * answered, and a job with no answer stays where it is. A call with a job open to us also answers the name
 * on Market's call list as Pursuing. The rules are `builderCall.ts`, and every write goes through a table
 * the app already writes (`builderCallIo.ts`).
 */
const muted: CSSProperties = { color: 'var(--text-muted)', fontSize: '0.78rem' }
const card: CSSProperties = { border: '1px solid var(--border)', borderRadius: 10, background: 'var(--surface)', padding: '12px 14px' }
const plain: CSSProperties = { background: 'var(--surface)', color: 'var(--text)', border: '1px solid var(--border)', borderRadius: 8, padding: '6px 10px', fontSize: '0.8125rem', minHeight: 34, cursor: 'pointer', fontFamily: 'inherit' }
const answerPress = (on: boolean, tall: boolean): CSSProperties => ({
  padding: '7px 12px',
  borderRadius: 999,
  fontSize: '0.8125rem',
  border: `1px solid ${on ? '#2563eb' : 'var(--border)'}`,
  background: on ? 'var(--bg-blue-tint)' : 'var(--surface)',
  color: on ? 'var(--text-blue-800)' : 'var(--text)',
  fontWeight: on ? 600 : 400,
  minHeight: tall ? 44 : 36,
  cursor: 'pointer',
  fontFamily: 'inherit',
})

/** What the last save did, said beside the press until an answer is pressed again. */
type Saved = { words: string | null; lead: string | null; failed: string | null; market: string | null; marketFailed: string | null }

export function BuilderCallCard({
  name,
  row,
  jobs,
  permits,
  authUserId,
  todayYmd,
  isMobile,
  onSaved,
  onClose,
}: {
  /** The company's name as its page says it. */
  name: string
  row: BuilderRow
  /** The company's open jobs, as *Working on now* lists them. */
  jobs: readonly ProfileJob[]
  /** The company's permits as the page read them. */
  permits: readonly ResearchPermitRow[]
  authUserId: string
  todayYmd: string
  isMobile: boolean
  /** A save landed: the page reads its jobs again. */
  onSaved: () => void
  onClose: () => void
}) {
  const [got, setGot] = useState<CallAnswers>({})
  const [role, setRole] = useState<PermitLeadRole>(() => callLeadRole(row))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState<Saved | null>(null)
  /** The lead of a call already logged, while some of its answers still wait to be kept. */
  const [logged, setLogged] = useState<{ prospectId: string } | null>(null)

  const steps = callSteps(jobs, got)
  const dead = saving || steps.length === 0
  const deckWords = LEAD_DECK_WORDS[leadDeck(role)]

  const press = (jobId: string, answer: (typeof CALL_ANSWERS)[number]) => {
    if (saving) return
    setGot((g) => pressAnswer(g, jobId, answer))
    setError(null)
    // A press after a clean save starts the next call. A press after a failed answer is still this call, and its reason stays.
    setSaved((was) => (logged && was ? { words: null, lead: null, failed: was.failed, market: null, marketFailed: null } : null))
  }

  const save = async () => {
    if (dead) return
    setSaving(true)
    setError(null)
    try {
      const outcome = await runCall(steps, builderCallWriters({ name, builderKey: row.key, role, userId: authUserId, todayYmd, permits, note: callNoteWords(jobs, got) }), logged)
      const failedIds = new Set(outcome.failed.map((f) => f.jobId))
      setSaved({
        words: callSavedWords(name, steps.length - failedIds.size),
        lead: logged ? null : callLeadWords(outcome.made, deckWords),
        failed: callFailedWords(jobs, outcome.failed),
        market: outcome.market ? callMarketWords(todayYmd) : null,
        marketFailed: outcome.marketFailed ? callMarketFailedWords(outcome.marketFailed) : null,
      })
      // An answer that could not be kept stays lit, and the next press keeps it without a second call.
      setGot((g) => Object.fromEntries(Object.entries(g).filter(([jobId]) => failedIds.has(jobId))))
      setLogged(failedIds.size > 0 ? { prospectId: outcome.prospectId } : null)
      onSaved()
    } catch (e) {
      setError(formatErrorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <section aria-label="One call, every job" data-builder-call={row.key} style={card}>
      <div style={{ display: 'flex', gap: 10, alignItems: 'baseline', flexWrap: 'wrap' }}>
        <h3 style={{ margin: 0, fontSize: '0.9375rem', fontWeight: 600 }}>On the phone with {name}</h3>
        <span style={{ flex: '1 1 auto' }} />
        <button type="button" onClick={onClose} disabled={saving} style={{ ...plain, minHeight: isMobile ? 44 : 34 }}>
          Close the call
        </button>
      </div>
      <div style={{ ...muted, margin: '4px 0 6px' }}>Press an answer on each job, then save the call. One call is logged, and each job gets its own answer.</div>

      {jobs.map((j) => (
        <div key={j.id} data-call-job={j.id} style={{ padding: '10px 0', borderTop: '1px solid var(--border)', display: 'grid', gap: 6 }}>
          <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start', justifyContent: 'space-between' }}>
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
          <div role="group" aria-label={`Answer for ${j.title} at ${j.address}`} style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {CALL_ANSWERS.map((a) => (
              <button key={a} type="button" aria-pressed={got[j.id] === a} onClick={() => press(j.id, a)} style={answerPress(got[j.id] === a, isMobile)}>
                {CALL_ANSWER_WORDS[a]}
              </button>
            ))}
          </div>
        </div>
      ))}

      <div style={{ borderTop: '1px solid var(--border)', paddingTop: 10, display: 'grid', gap: 8 }}>
        {!logged && (
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <label htmlFor="builder-call-role" style={{ ...muted, fontWeight: 600 }}>
              They are
            </label>
            <select id="builder-call-role" value={role} onChange={(e) => setRole(e.target.value as PermitLeadRole)} disabled={saving} style={{ border: '1px solid var(--border)', borderRadius: 8, padding: '7px 10px', fontFamily: 'inherit', fontSize: '0.8125rem', background: 'var(--surface)', color: 'var(--text)', minHeight: isMobile ? 44 : 36 }}>
              {(Object.keys(PERMIT_LEAD_ROLE_WORDS) as PermitLeadRole[]).map((r) => (
                <option key={r} value={r}>
                  {PERMIT_LEAD_ROLE_WORDS[r]}
                </option>
              ))}
            </select>
            <span style={{ ...muted, flex: '1 1 220px' }}>{callLandsWords(deckWords)}</span>
          </div>
        )}

        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            type="button"
            aria-disabled={dead}
            onClick={() => void save()}
            style={{ background: dead ? DEAD_PRESS_FILL : '#2563eb', color: dead ? DEAD_PRESS_TEXT : '#ffffff', border: 0, borderRadius: 8, padding: '10px 16px', fontSize: '0.875rem', fontWeight: 600, minHeight: 44, cursor: dead ? 'default' : 'pointer', fontFamily: 'inherit' }}
          >
            {saving ? 'Saving…' : logged ? callRetryLabel(steps.length) : callSaveLabel(steps.length)}
          </button>
          <span data-call-say="" style={{ fontSize: '0.8125rem', flex: '1 1 240px', color: saved?.words ? 'var(--text)' : 'var(--text-muted)' }}>
            {saved?.words ? (
              <>
                <ValueSentence text={saved.words} />
                {saved.lead ? ` ${saved.lead}` : ''}
              </>
            ) : (
              <ValueSentence text={callSayWords(jobs, got)} />
            )}
          </span>
        </div>
        {/* Market's call list (the owner's answer of 2026-12-07): said before the save while a job is lit Open to us, and after it. */}
        {saved?.market ? (
          <div data-call-market="" style={{ fontSize: '0.8125rem' }}>
            <ValueSentence text={saved.market} />
          </div>
        ) : (
          !saved?.words && callMarksMarket(steps) && (
            <div data-call-market="" style={muted}>
              {CALL_MARKET_SAY}
            </div>
          )
        )}
        {saved?.marketFailed && (
          <div data-call-market-failed="" style={{ color: 'var(--text-red-700)', fontSize: '0.8125rem' }}>
            {saved.marketFailed}
          </div>
        )}
        {saved?.failed && (
          <div data-call-failed="" style={{ color: 'var(--text-red-700)', fontSize: '0.8125rem' }}>
            {saved.failed}
          </div>
        )}
        {error && (
          <div role="alert" style={{ color: 'var(--text-red-700)', fontSize: '0.8125rem' }}>
            {error}
          </div>
        )}
      </div>
    </section>
  )
}
