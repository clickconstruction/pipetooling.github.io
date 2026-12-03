/**
 * Prospects → Permits on the address (punch list #307): the Needs you line *names on permits look
 * like a customer* opens Builders with the **Looks like a customer** chip already on, in the city
 * that has some. Builders and the chip ride the address, so a reload comes back to them. Market
 * rides it the same way (punch list #405). The
 * city is taken once when the tab opens and remembered by the browser from there, as every city
 * a person picks is. No React, no Supabase.
 */
import { permitCity } from '../../../supabase/functions/_shared/permitCities'

const VIEW = 'view'
const LOOKS = 'looks'
const CITY = 'city'

/**
 * The views of the Permits tab that ride the address. Every other view opens from Skim. The three places an
 * answered permit sits ride it since v2.8772 (punch list #450), so Prospects' Decide step has an address.
 */
export type PermitsLinkView = 'builders' | 'market' | 'investigating' | 'pursuing' | 'closed'

/** The tab's own name for a place an answered permit sits: Investigating is `kept` there. */
export type PermitsLinkPlace = 'kept' | 'pursuing' | 'closed'
const PLACE_OF: Partial<Record<string, PermitsLinkPlace>> = { investigating: 'kept', pursuing: 'pursuing', closed: 'closed' }
/** The address's word for a view of the tab, or null for a view that does not ride it. */
export function permitsLinkViewOf(view: string): PermitsLinkView | null {
  if (view === 'builders' || view === 'market' || view === 'pursuing' || view === 'closed') return view
  return view === 'kept' ? 'investigating' : null
}

/** What the address asks of the Permits tab. */
export type PermitsLink = {
  /** Open on Builders, not on Skim. */
  builders: boolean
  /** Open on Market, not on Skim. */
  market: boolean
  /** Open on Investigating, Pursuing or Closed. */
  place: PermitsLinkPlace | null
  /** The **Looks like a customer** chip is on. Only on Builders. */
  looks: boolean
  /** The city to open in, when it is one the pull reads. */
  city: string | null
}

export function readPermitsLink(params: URLSearchParams): PermitsLink {
  const builders = params.get(VIEW) === 'builders'
  return { builders, market: params.get(VIEW) === 'market', place: PLACE_OF[params.get(VIEW) ?? ''] ?? null, looks: builders && params.get(LOOKS) === '1', city: permitCity(params.get(CITY))?.name ?? null }
}

/** Builders with the **Looks like a customer** chip on, in a city when one is named. */
export function lookAlikesHref(city: string | null | undefined): string {
  const params = new URLSearchParams({ tab: 'permits', [VIEW]: 'builders', [LOOKS]: '1' })
  const named = permitCity(city)?.name
  if (named) params.set(CITY, named)
  return `/prospects?${params.toString()}`
}

/** Market, in a city when one is named. */
export function marketHref(city: string | null | undefined): string {
  const params = new URLSearchParams({ tab: 'permits', [VIEW]: 'market' })
  const named = permitCity(city)?.name
  if (named) params.set(CITY, named)
  return `/prospects?${params.toString()}`
}

/**
 * The address for the view on screen: Builders and Market say so, and any other view (`null`)
 * drops the key. The chip stays only on Builders. The city is dropped either way: the tab took
 * it when it opened.
 */
export function permitsLinkForView(params: URLSearchParams, view: PermitsLinkView | null): URLSearchParams {
  const next = new URLSearchParams(params)
  next.delete(CITY)
  if (view) next.set(VIEW, view)
  else next.delete(VIEW)
  if (view !== 'builders') next.delete(LOOKS)
  return next
}

/** The address with the **Looks like a customer** chip on or off. */
export function permitsLinkWithLooks(params: URLSearchParams, on: boolean): URLSearchParams {
  const next = new URLSearchParams(params)
  if (on) next.set(LOOKS, '1')
  else next.delete(LOOKS)
  return next
}

/** The address with nothing of the Permits tab's own on it: the tab opens on Skim when its name is pressed. */
export function permitsLinkCleared(params: URLSearchParams): URLSearchParams {
  const next = new URLSearchParams(params)
  for (const key of [VIEW, LOOKS, CITY]) next.delete(key)
  return next
}

/** `sheet=1` opens the sheet of what we want over the skim (punch list #464, step 2), so the Overview's press lands on it. */
const SHEET = 'sheet'
export const permitsLinkSheetOpen = (params: URLSearchParams): boolean => params.get(SHEET) === '1'

/** The address with the sheet of what we want open or shut. */
export function permitsLinkWithSheet(params: URLSearchParams, open: boolean): URLSearchParams {
  const next = new URLSearchParams(params)
  if (open) next.set(SHEET, '1')
  else next.delete(SHEET)
  return next
}
