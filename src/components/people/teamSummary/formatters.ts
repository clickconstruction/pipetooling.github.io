// Pure formatting helpers used across the inline Team Summary surface.
//
// Mirrors the `escH`, `fmtH`, `fmtPct`, `fmtPct1`, `fmtMoney`,
// `fmtMoneyPerHr`, `dowShort`, and `dayHeaderLabel` helpers that lived
// inside the iframe IIFE in `People.tsx`. React handles HTML-escaping
// for us in JSX, so `escH` is unnecessary — text content goes straight
// through `{value}`.

import { splitPartsRate, payConfigSourceFor, enrichTeamSummaryRowsForInline } from '../../../lib/people/teamSummaryEnrich'

/** "1,248.1" — one decimal, with en-US thousands separators. */
export function fmtH(n: number): string {
  return (Math.round(n * 10) / 10).toLocaleString('en-US', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })
}

/** Whole percent, e.g. "75%". */
export function fmtPct(n: number): string {
  return `${Math.round(n)}%`
}

/** One-decimal percent, e.g. "12.5%". */
export function fmtPct1(n: number): string {
  return `${(Math.round(n * 10) / 10).toFixed(1)}%`
}

/**
 * Money formatter — rounds to whole dollars and uses en-US thousands
 * separators. Negative values render with a leading "-$" rather than
 * the locale-default "($)" notation so they read as accounting deltas.
 */
export function fmtMoney(n: number): string {
  return `${n < 0 ? '-$' : '$'}${Math.round(Math.abs(n)).toLocaleString('en-US', {
    maximumFractionDigits: 0,
  })}`
}

/** Money per hour, e.g. "$45/hr". */
export function fmtMoneyPerHr(n: number): string {
  return `${fmtMoney(n)}/hr`
}

/** Three-letter day-of-week from "YYYY-MM-DD"; "" on bad input. */
export function dowShort(dateStr: string | null | undefined): string {
  if (!dateStr) return ''
  // Local-noon parse to dodge UTC drift, e.g. 2026-05-12T12:00:00.
  const dt = new Date(`${dateStr}T12:00:00`)
  if (Number.isNaN(dt.getTime())) return ''
  return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][dt.getDay()] ?? ''
}

/** "Mon 2026-05-12"; weekday omitted when `dateStr` is invalid. */
export function dayHeaderLabel(dateStr: string): string {
  const dow = dowShort(dateStr)
  return (dow ? `${dow} ` : '') + dateStr
}

export { splitPartsRate, payConfigSourceFor, enrichTeamSummaryRowsForInline }
