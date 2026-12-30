import { useContext, useEffect, useState } from 'react'
import type { ReviewJournal } from '../../hooks/useReviewJournal'
import { robotReview, releasedResult, type ReviewLine } from '../../lib/bids/robotReview'
import type { AstraBid } from '../../lib/bids/astraBid'
import { moneyWords } from '../../lib/moneyParts'
import { supabase } from '../../lib/supabase'
import { formatErrorMessage, withSupabaseRetry } from '../../utils/errorHandling'
import { AstraSurfaceContext } from './AstraSurface'
import { MoneyText } from '../Money'

const tabs = ['counts', 'takeoffs', 'labor', 'pricing'] as const
export type ReviewTab = (typeof tabs)[number]
const names = { counts: 'Counts', takeoffs: 'Takeoffs', labor: 'Labor', pricing: 'Pricing' }
const hints = {
  counts:
    'Use the Counts comparison below to review a match. Undo is available there while the row is unchanged.',
  takeoffs: 'Check the assembly and any existing parts before entering a quantity.',
  labor: 'These are total line hours. Verify the split by stage before using hours per fixture.',
  pricing:
    'Check the current price book and any fixed price or override. Labor is included in installed rates.',
}
export type WorksheetLink = {
  allowed: (tab: ReviewTab) => boolean
  open: (tab: ReviewTab, indices: number[]) => void
}
export type Reference = {
  bid: string
  owner: string
  tab: ReviewTab
  version: string | null
  token: string
  indices: number[]
}

function value(tab: ReviewTab, line: ReviewLine) {
  const qty = line.count + ' ' + line.unit
  if (tab === 'labor') return line.hours == null ? null : line.hours + ' hr total for ' + qty
  if (tab === 'pricing')
    return line.rate == null || line.exposure == null
      ? null
      : moneyWords(line.rate) + ' per ' + line.unit + ' × ' + line.count + ' = ' + moneyWords(line.exposure)
  if (tab === 'counts' && !line.fixture) return null
  return qty
}

function topic(tab: ReviewTab, line: ReviewLine) {
  return names[tab] + ' comparison · ' + line.name + ' · PDF ' + line.page + ' · ' + line.source
}

function selection(tab: ReviewTab, line: ReviewLine, journal: ReviewJournal) {
  const picked = journal.active(topic(tab, line))
  return picked?.choice === 'basis' && picked.detail === value(tab, line)
}

type Props = { journal: ReviewJournal; link: WorksheetLink; lines: ReviewLine[] }

export function WorksheetChoices({ journal, link, lines, line }: Props & { line: ReviewLine }) {
  return (
    <details>
      <summary>Compare on a worksheet</summary>
      <p>Choose each value separately. Selections stay in your review and leave worksheet values alone.</p>
      {tabs.filter(link.allowed).map((tab) => {
        const detail = value(tab, line)
        if (!detail) return null
        const subject = topic(tab, line)
        if (lines.some((other) => other !== line && subject === topic(tab, other)))
          return <p key={tab}>Several rows share this source. Compare in {names[tab]} manually.</p>
        const selected = selection(tab, line, journal)
        return (
          <div key={tab} className="rr-row">
            <span>
              {names[tab]} · <MoneyText text={detail} />
            </span>
            <button
              type="button"
              disabled={journal.disabled}
              onClick={() =>
                void journal.save(subject, selected ? 'reopen' : 'basis', selected ? '' : detail)
              }
            >
              {selected ? 'Undo selection' : 'Select for ' + names[tab]}
            </button>
            {selected && (
              <button type="button" disabled={journal.disabled}
                onClick={()=>link.open(tab,[lines.indexOf(line)])}>View in {names[tab]}</button>
            )}
          </div>
        )
      })}
    </details>
  )
}
export function WorksheetLinks({ journal, link, lines }: Props) {
  return (
    <div className="rr-row">
      {tabs.filter(link.allowed).map((tab) => {
        const selected = lines.flatMap((l, i) =>
          selection(tab, l, journal) &&
          lines.filter((other) => topic(tab, other) === topic(tab, l)).length === 1
            ? [i]
            : [],
        )
        return selected.length ? (
          <button
            key={tab}
            type="button"
            disabled={journal.disabled}
            onClick={() => link.open(tab, selected)}
          >
            Compare in {names[tab]} · {selected.length}
          </button>
        ) : null
      })}
    </div>
  )
}

// Carry only positions and a version token across tabs, never a cached price,
// note or bid result. An authorized fresh response must still match.
export function ReviewWorksheet({ reference, close }: { reference: Reference; close: () => void }) {
  const row = useContext(AstraSurfaceContext)?.row?.(reference.bid)
  if (row && (!row.mine || row.hidden || row.state !== 'review')) return null
  return <ReadWorksheet reference={reference} close={close} />
}
function ReadWorksheet({ reference, close }: { reference: Reference; close: () => void }) {
  const [work, setWork] = useState<ReviewLine[]>()
  const [error, fail] = useState('')
  const { bid, tab, indices, token } = reference
  useEffect(() => {
    let ended = false
    void withSupabaseRetry(
      () => supabase.rpc('astra_bid', { p_bid: bid, p_action: 'status' }),
      'check worksheet reference',
    )
      .then((data) => {
        if (ended) return
        const view = data as unknown as AstraBid | null
        const draft = releasedResult(view)
        if (
          !view ||
          view.reviewKey !== token ||
          view.closed ||
          view.state !== 'review' ||
          draft?.kind !== 'draft'
        ) {
          fail('The review has changed. Reopen Robot Review to check the current work.')
          return
        }
        const lines = robotReview(draft).lines
        setWork(indices.flatMap((i) => (lines[i] ? [lines[i]] : [])))
      })
      .catch((e) => {
        if (!ended) fail(formatErrorMessage(e, 'Could not check the current review.'))
      })
    return () => {
      ended = true
    }
  }, [bid, token, indices])
  return (
    <section className="rr-head" aria-label="Selected worksheet references">
      <div className="rr-row">
        <strong>From Robot Review · {names[tab]}</strong>
        <button type="button" onClick={close}>
          Close comparison
        </button>
      </div>
      {error ? (
        <p role="alert">{error}</p>
      ) : work ? (
        <>
          <p>{hints[tab]} This preview leaves the worksheet unchanged.</p>
          <div className="rr-changes">
            {work.map((line, i) => (
              <article key={i}>
                <strong>
                  {line.name} · <MoneyText text={value(tab, line) ?? 'Check manually'} />
                </strong>
                <p>
                  PDF {line.page} · {line.source}
                </p>
                {line.flag && <b className="rr-caution">{line.flag}</b>}
              </article>
            ))}
          </div>
        </>
      ) : (
        <p role="status">Checking the current review…</p>
      )}
    </section>
  )
}
