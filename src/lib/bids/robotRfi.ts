import type { RfiRow } from './rfiFlow'

export type RobotRfiFields = { sheet_ref: string; question: string; robot_impact: string }
export type RobotRfiSnapshot = {
  revision: string
  stale: boolean
  user: string
  bid: { id: string; customer_id: string | null; customers: { name: string | null } }
  label: string
  row: (RfiRow & { updated_at: string }) | null
}

// Only the question is input. Never merge recommendations, private replies or bid data.
// Prefer a short neutral prompt over carrying a price or internal direction into a draft.
export function robotRfiFields(text: string, row?: RfiRow | null): RobotRfiFields {
  if (row) return { sheet_ref: row.sheet_ref ?? '', question: row.question, robot_impact: row.robot_impact ?? '' }
  const sheet = text.match(/\b(?:[A-Z]{1,3}[-.]?\d{1,4}(?:\.\d+)?|PDF page \d+)\b/)?.[0]
  const room = text.match(/\b(?:room|area|unit)\s+[\w-]+/i)?.[0]
  const ref = [sheet, room].filter(Boolean).join(' · ')
  const clean = text.replace(/\s+/g, ' ').trim()
  const ask = clean.match(/[^.!?]*\?/)?.[0]?.trim()
  const sensitive =
    /[$@%]|https?:|\b(?:rates?|costs?|price book|margin|markup|profit|bid total|our count|robot|astra|internal|recommend|dollars?|usd)\b/i
  const alternate = clean.match(/\balternate [a-z0-9-]+\b/i)?.[0]
  if (alternate && /\binclude\b/i.test(clean)) {
    return {
      sheet_ref: ref,
      question:
        'Please confirm whether ' +
        alternate +
        (room ? ' in ' + room : '') +
        ' should be included in the base bid or priced separately.',
      robot_impact: 'This determines which work belongs in the base scope.',
    }
  }
  return {
    sheet_ref: ref,
    question: ask && !sensitive.test(ask) ? ask.replace(/\bshould (?:we|I)\b/i, 'should the subcontractor') : '',
    robot_impact: 'This clarification will determine the scope to include in our bid.',
  }
}
