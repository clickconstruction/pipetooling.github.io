import type { CSSProperties } from 'react'
import { ChangeableValue, ValueLine, ValueLines, WorkedOutValue } from '../valuesInPlace/ValuesInPlace'
import type { BidDayQuietStretch } from '../../lib/clock/bidDayLabels'
import { quietChoices, quietValue } from '../../lib/clock/bidDaySaid'

/**
 * The quiet stretches of a session, one a line (punch list #475, pick 3 of the owner's ask of 2026-12-09): when it
 * was, how long, and where it went. The app guesses the bid opened next. On the person's own day a line is a press
 * that gives the stretch to another bid of the day or marks it as not on a bid, and a stretch the person placed has a
 * press that hands it back to the app's guess. The lines, their words and the choices are the kernels'
 * (`bidDayLabels.ts`, `bidDaySaid.ts`). Anywhere else the lines only read, with the sentence that says why.
 *
 * A day in several sessions draws one list a session. The line under the heading, which says why the lines only read
 * or how to change one, is the day's to say once: the first list draws it and the rest leave it out (`caption`).
 */

const muted: CSSProperties = { color: 'var(--text-muted)' }

export function SessionQuietLines({
  quiet,
  bids,
  lock,
  onSay,
  caption = true,
}: {
  quiet: readonly BidDayQuietStretch[]
  /** The kept bids of the day: what a stretch can be given to. */
  bids: ReadonlyArray<{ bidId: string; number: string; name: string }>
  /** Why nothing can be changed here, or null when it can. */
  lock: string | null
  /** Saves the choice for one stretch: a bid's id, the value for no bid, or '' for the app's guess. */
  onSay: (stretch: BidDayQuietStretch, picked: string) => Promise<void>
  /** Whether this list draws the line under its heading. False on every list of a day after its first. */
  caption?: boolean
}) {
  if (quiet.length === 0) return null
  const choices = quietChoices(bids)
  return (
    <div style={{ marginTop: 8, fontSize: '0.8125rem' }} data-quiet-lines>
      <div style={{ fontWeight: 600 }}>Where the quiet time went</div>
      {caption ? (
        <div style={{ ...muted, fontSize: '0.75rem', marginBottom: 4 }} data-quiet-caption>
          {lock ?? 'Quiet time is time on the clock with no bid open in Bids. Change a line that went somewhere else.'}
        </div>
      ) : null}
      <ValueLines>
        {quiet.map((q) => {
          const dot = (
            <span
              aria-hidden
              style={{
                display: 'inline-block',
                width: 6,
                height: 12,
                borderRadius: 3,
                marginRight: 5,
                verticalAlign: '-1px',
                background: q.color ?? 'var(--border-strong)',
              }}
            />
          )
          return (
            <ValueLine key={`${q.fromMs}-${q.toMs}`} label={q.when}>
              <span data-quiet-line={q.by}>
                <WorkedOutValue>{q.length}</WorkedOutValue> <span style={muted}>on</span> {dot}
                {lock ? (
                  <>
                    <WorkedOutValue>{q.where}</WorkedOutValue> <span style={muted}>{q.by === 'said' ? 'said' : 'guess'}</span>
                  </>
                ) : q.by === 'said' ? (
                  <>
                    <ChangeableValue
                      text={q.where}
                      label={`where ${q.when} went`}
                      type="choice"
                      value={quietValue(q)}
                      choices={choices}
                      onKeep={(picked) => onSay(q, picked)}
                      backToDefault={{ label: "Back to the app's guess", onPress: () => onSay(q, '') }}
                    />{' '}
                    <span style={muted}>said</span>
                  </>
                ) : (
                  <ChangeableValue
                    text={q.where}
                    label={`where ${q.when} went`}
                    type="choice"
                    value=""
                    choices={choices}
                    onKeep={(picked) => onSay(q, picked)}
                    fromDefault="guess"
                    setOwnLabel="Change"
                  />
                )}
              </span>
            </ValueLine>
          )
        })}
      </ValueLines>
    </div>
  )
}
