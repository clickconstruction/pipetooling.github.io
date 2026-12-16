import type { CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { ChangeableValue, WorkedOutValue } from '../valuesInPlace/ValuesInPlace'
import { todayYmdInAppTz } from '../../utils/dateUtils'
import {
  PAY_COUNTING_START_UNSET_WORDS,
  payCountingStartChange,
  payCountingStartChangeWords,
  payCountingStartCheck,
  payCountingStartDayWords,
  parsePayCountingStart,
  type SetAsideDay,
  type SetAsideStub,
} from '../../lib/people/payCountingStart'
import type { PayCountingStart } from '../../hooks/usePayCountingStart'
import { PAY_OFFSETS_HREF } from '../../lib/people/payrollViewSwitch'

const LINE: CSSProperties = { margin: '0 0 0.5rem', fontSize: '0.8125rem', color: 'var(--text-muted)' }
const SHORT: CSSProperties = { fontSize: '0.8125rem', color: 'var(--text-muted)', whiteSpace: 'nowrap' }
const SHORT_DAY: CSSProperties = { fontWeight: 600, color: 'var(--text-link)', textDecoration: 'underline', textUnderlineOffset: 2 }

export type PayCountingStartLineProps = {
  counting: PayCountingStart
  /**
   * What a change is measured over: every approved day on file, the reports, and each person's wage. A screen that
   * holds one person's days hands in those, and the line then speaks for that person alone.
   */
  dayHours: readonly SetAsideDay[]
  payStubs: readonly SetAsideStub[]
  wageForPerson: (name: string) => number | null
}

/**
 * The sentence that says where pay is counted from (punch list #467), the day a value in place. A dev and the
 * controller press it: it becomes its own field with Keep and Cancel, and one line under the field says what the
 * change would do before it is kept. Anyone else reads the day as plain bold.
 */
export function PayCountingStartLine({ counting, dayHours, payStubs, wageForPerson }: PayCountingStartLineProps) {
  const { start, canChange, save } = counting
  const text = start == null ? PAY_COUNTING_START_UNSET_WORDS : payCountingStartDayWords(start)
  const tail = start == null ? '. Every hour on no pay report is counted as owed.' : '. Hours before that are not counted.'
  return (
    <p className="payCountingStart" style={LINE} data-pay-counting-start={start ?? ''}>
      Counting pay from{' '}
      {canChange ? (
        <ChangeableValue
          text={text}
          label="the day pay is counted from"
          type="date"
          value={start ?? ''}
          max={todayYmdInAppTz()}
          canClear
          hint="Hours before this day are not owed."
          check={(draft) => payCountingStartCheck(draft, todayYmdInAppTz())}
          preview={(draft) => {
            const to = parsePayCountingStart(draft)
            if (draft.trim() !== '' && to == null) return null
            return payCountingStartChangeWords(to, payCountingStartChange({ dayHours, payStubs, now: start, to, wageForPerson }))
          }}
          onKeep={(value) => save(value)}
        />
      ) : (
        <WorkedOutValue>{text}</WorkedOutValue>
      )}
      <span className="payCountingStartTail">{tail}</span>
    </p>
  )
}

/**
 * The short form, for the one line over Payroll → Balances (punch list #470): four words and the day. That screen
 * does not hold every person's hours and could not say what a change would do, so the day is not a field there.
 * It is the door to Offsets, where Settle up changes it and says what the change sets aside. Someone who cannot
 * change it reads the day as plain bold. With no day set there is nothing to say, and nothing is drawn.
 */
export function PayCountingStartShort({ start, canChange }: { start: string | null; canChange: boolean }) {
  if (start == null) return null
  const day = payCountingStartDayWords(start)
  return (
    <span style={SHORT} data-pay-counting-start={start}>
      Counting pay from{' '}
      {canChange ? (
        <Link to={PAY_OFFSETS_HREF} aria-label={`${day}. Change the day pay is counted from, on Offsets`} title="Change this day on Offsets" style={SHORT_DAY}>
          {day}
        </Link>
      ) : (
        <WorkedOutValue>{day}</WorkedOutValue>
      )}
    </span>
  )
}
