/**
 * The one question a clock in away from the job asks (punch list #504, PR 2): *You are 4 miles from the job. Where
 * are you?*, with four answers and one tap. The answer rides with the press on `clock_sessions.clock_in_away_answer`,
 * and the press is never refused: it is saved before the phone's place is back, so the question comes after it.
 *
 * Nobody is asked on the lot, with no place, with a place that is not sure, or on a job with no point. A person who
 * closes the question leaves a blank, and Hours then shows the distance with no *said*.
 *
 * Pure: whether to ask, the four answers and their words, and what a phone's accuracy means. The measure itself is
 * `pressPlace.ts`; the reads and the save are `pressAwayAskIo.ts`.
 */
import type { LatLng } from '../jobTravelEstimate'
import { pressAgainstJob, pressAwayQuestion, pressIsAway, type PressPoint } from './pressPlace'

export const PRESS_AWAY_ANSWERS = ['supply_house', 'shop', 'on_my_way', 'elsewhere'] as const
export type PressAwayAnswer = (typeof PRESS_AWAY_ANSWERS)[number]

/** The four presses, as the sheet names them. */
export const PRESS_AWAY_LABEL: Record<PressAwayAnswer, string> = {
  supply_house: 'At the supply house',
  shop: 'At the shop',
  on_my_way: 'On my way',
  elsewhere: 'Somewhere else',
}

/** The same four inside a line: *said: at the supply house*. */
const PRESS_AWAY_SAID: Record<PressAwayAnswer, string> = {
  supply_house: 'at the supply house',
  shop: 'at the shop',
  on_my_way: 'on my way',
  elsewhere: 'somewhere else',
}

/** A stored answer as one of the four, or null for a blank and for anything else. */
export function pressAwayAnswerOf(value: unknown): PressAwayAnswer | null {
  return typeof value === 'string' && (PRESS_AWAY_ANSWERS as readonly string[]).includes(value) ? (value as PressAwayAnswer) : null
}

/** *said: at the supply house*, or null when the person gave no answer. */
export function pressAwaySaidWords(value: unknown): string | null {
  const answer = pressAwayAnswerOf(value)
  return answer ? `said: ${PRESS_AWAY_SAID[answer]}` : null
}

export const PRESS_AWAY_WORDS = {
  title: 'Where are you?',
  /** Under the question, so the person knows what the tap does and that the clock is already running. */
  note: 'You are clocked in. Your answer goes with this clock in.',
  saved: (answer: PressAwayAnswer) => `Saved. Your clock in says ${PRESS_AWAY_SAID[answer]}.`,
  failed: 'Could not save your answer.',
  saving: 'Saving…',
} as const

/**
 * A phone's own error as meters: a number from zero up, to the tenth. Anything else is no accuracy, and a place with
 * none is measured as every place was before the column.
 */
export function accuracyMetersOf(value: unknown): number | null {
  const n = typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN
  if (!Number.isFinite(n) || n < 0 || n > 10_000_000) return null
  return Math.round(n * 10) / 10
}

/** What the session says of itself when the place comes back. */
export type ClockInAskFacts = {
  /** The job's, the bid's or the office's point; null when there is none to measure against. */
  jobPoint: LatLng | null
  /** The session is still open. A press already clocked out is not asked about. */
  open: boolean
  /** An answer is already on the press. */
  answered: boolean
}

/** The question to ask, or null when this press is not asked about. */
export function clockInAsk(press: PressPoint | null | undefined, facts: ClockInAskFacts | null | undefined, offLotMiles: number): { miles: number; question: string } | null {
  if (!facts || !facts.open || facts.answered) return null
  const place = pressAgainstJob(press, facts.jobPoint, offLotMiles)
  return pressIsAway(place) ? { miles: place.miles, question: pressAwayQuestion(place.miles) } : null
}
