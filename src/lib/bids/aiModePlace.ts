/**
 * Where a person is in AI mode on Bids (punch list #517, PR 3): whether the mode is on, which bid is open over the
 * board, and what the list was narrowed to. Pure, apart from the lines that read and write the device.
 *
 * - The device remembers the mode for each person. The first visit opens in Human (pick 3 on the card, answered
 *   2026-12-17).
 * - The address carries it too: `mode=ai`. With a tab and a `bidId` it names the bid open over the board, so a reload
 *   comes back to it and the browser's Back closes it. Plans is not a tab of the page, so `tab=plans` is AI mode's own.
 * - `details` names the bid whose details lie over the list, on a screen too narrow for both. It stays in the address of a
 *   bid opened from there, so the way back finds the details where they were.
 * - The browser tab keeps what the list is narrowed to, so a reload and a visit to another page come back to it.
 * - A link that asks for something only Human's board draws opens Human, and changes nothing the device remembers.
 */
import { DEVELOPMENT_FILTER_PARAM } from '../developments/developmentFilterMenu'
import { PRICING_RULES_FLAG } from './pricingRulesAddress'
import { PULSE_BREAKDOWN_PARAM } from './pulsePersonBreakdown'
import { isBidWorkflowTab } from './bidsTabAccess'
import { isAiFilter, type AiFilter, type AiView } from './aiBoard'

export const AI_MODE_PARAM = 'mode'
export const AI_DETAILS_PARAM = 'details'
/** AI mode's own Plans view. No tab of the page has this key. */
export const AI_PLANS_TAB = 'plans'
const HUMAN_BOARD_PARAMS = [DEVELOPMENT_FILTER_PARAM, PRICING_RULES_FLAG, PULSE_BREAKDOWN_PARAM, 'lostSummary', 'review']

export type AiOpenBid = { id: string; view: AiView }

/** The address names something only Human's board draws. */
export function asksForHumanBoard(search: string): boolean {
  const p = new URLSearchParams(search)
  return HUMAN_BOARD_PARAMS.some((key) => p.has(key))
}

/**
 * Is the mode on? A link only Human can answer comes first, then what the person pressed since the page opened, then
 * the address, then what the device remembers.
 */
export function aiModeOn(search: string, pressed: boolean | null, remembered: boolean | null): boolean {
  if (asksForHumanBoard(search)) return false
  if (pressed != null) return pressed
  if (new URLSearchParams(search).get(AI_MODE_PARAM) === 'ai') return true
  return remembered ?? false
}

/** The bid the address says is open over the AI board. */
export function aiOpenBidIn(search: string): AiOpenBid | null {
  const p = new URLSearchParams(search)
  const id = p.get('bidId')
  const tab = p.get('tab')
  if (p.get(AI_MODE_PARAM) !== 'ai' || !id) return null
  return tab === AI_PLANS_TAB || isBidWorkflowTab(tab) ? { id, view: tab } : null
}

/** The bid whose details the address says lie over the list. */
export function aiDetailsIn(search: string): string | null {
  const p = new URLSearchParams(search)
  return (p.get(AI_MODE_PARAM) === 'ai' && p.get(AI_DETAILS_PARAM)) || null
}

/** The board's address with one bid's details over the list, or with none. */
export function withAiDetails(params: URLSearchParams, bidId: string | null): URLSearchParams {
  const next = new URLSearchParams(params)
  next.set('tab', 'bid-board')
  next.delete('bidId')
  next.set(AI_MODE_PARAM, 'ai')
  if (bidId) next.set(AI_DETAILS_PARAM, bidId)
  else next.delete(AI_DETAILS_PARAM)
  return next
}

/** Takes the mode out of an address, and the details with it: they are AI mode's alone. */
export function dropAiMode(params: URLSearchParams): void {
  params.delete(AI_MODE_PARAM)
  params.delete(AI_DETAILS_PARAM)
}

/** `tab=plans` with no AI mode to draw it: the Bid Board shows the bid instead. Null when the address stands. */
export function withoutAiPlans(params: URLSearchParams, canUseAi: boolean): URLSearchParams | null {
  if (params.get('tab') !== AI_PLANS_TAB || (canUseAi && aiOpenBidIn(params.toString()))) return null
  const next = new URLSearchParams(params)
  next.set('tab', 'bid-board')
  dropAiMode(next)
  return next
}

/** The board's address once a person presses Human or AI mode. */
export function withAiMode(params: URLSearchParams, ai: boolean): URLSearchParams {
  const next = new URLSearchParams(params)
  next.set('tab', 'bid-board')
  next.delete('bidId')
  dropAiMode(next)
  if (ai) {
    next.set(AI_MODE_PARAM, 'ai')
    for (const key of HUMAN_BOARD_PARAMS) next.delete(key)
  }
  return next
}

/** The address of one bid open over the AI board. */
export function withAiOpenBid(params: URLSearchParams, open: AiOpenBid): URLSearchParams {
  const next = new URLSearchParams(params)
  next.set('tab', open.view)
  next.set('bidId', open.id)
  next.set(AI_MODE_PARAM, 'ai')
  return next
}

/** What the list is narrowed to and which bid is picked. It belongs to one trade: another trade starts clear. */
export type AiListPlace = {
  trade: string
  query: string
  person: string
  choice: string
  /** Null until a person presses a filter: the board then starts on `startingFilter`. */
  filter: AiFilter | null
}
export const emptyAiListPlace = (trade: string): AiListPlace => ({ trade, query: '', person: '', choice: '', filter: null })
export const aiListPlaceFor = (trade: string, kept: AiListPlace): AiListPlace =>
  kept.trade === trade ? kept : emptyAiListPlace(trade)

export const aiRowId = (bidId: string) => `ai-board-row-${bidId}`

export const aiModeKey = (userId: string) => `bids_ai_mode_${userId}`

/** Null when this person has never pressed the switch on this device. */
export function readAiMode(userId: string | null | undefined): boolean | null {
  if (!userId) return null
  try {
    const raw = localStorage.getItem(aiModeKey(userId))
    return raw === '1' ? true : raw === '0' ? false : null
  } catch {
    return null
  }
}

export function writeAiMode(userId: string | null | undefined, ai: boolean): void {
  if (!userId) return
  try {
    localStorage.setItem(aiModeKey(userId), ai ? '1' : '0')
  } catch {
    // Storage can be full or off. The mode still holds until the page closes.
  }
}

export const aiListPlaceKey = (userId: string) => `bids_ai_list_${userId}`

/** Null when this browser tab keeps nothing for this person, or what it keeps cannot be read. */
export function readAiListPlace(userId: string | null | undefined): AiListPlace | null {
  if (!userId) return null
  try {
    const kept = JSON.parse(sessionStorage.getItem(aiListPlaceKey(userId)) ?? 'null') as Partial<AiListPlace> | null
    if (!kept || typeof kept.trade !== 'string') return null
    const text = (value: unknown) => (typeof value === 'string' ? value : '')
    return {
      trade: kept.trade,
      query: text(kept.query),
      person: text(kept.person),
      choice: text(kept.choice),
      filter: isAiFilter(kept.filter) ? kept.filter : null,
    }
  } catch {
    return null
  }
}

export function writeAiListPlace(userId: string | null | undefined, place: AiListPlace): void {
  if (!userId) return
  try {
    sessionStorage.setItem(aiListPlaceKey(userId), JSON.stringify(place))
  } catch {
    // Storage can be full or off. The place still holds until the page closes.
  }
}
