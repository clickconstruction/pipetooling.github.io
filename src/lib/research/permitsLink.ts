/**
 * Prospects → Permits on the address (punch list #307): the Needs you line *names on permits look
 * like a customer* opens Builders with the **Looks like a customer** chip already on, in the city
 * that has some. Builders and the chip ride the address, so a reload comes back to them. Market
 * rides it the same way (punch list #405). A company's profile rides it on Builders (punch list #465):
 * `builder` is the name's key, so a profile has an address of its own and Back leaves it. The
 * city is taken once when the tab opens and remembered by the browser from there, as every city
 * a person picks is. No React, no Supabase.
 */
import { permitCity } from '../../../supabase/functions/_shared/permitCities'
import { builderKeyOf } from '../../../supabase/functions/_shared/permitLookup'

const VIEW = 'view'
const LOOKS = 'looks'
const CITY = 'city'
const BUILDER = 'builder'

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
  /** The key of the name whose profile is open. Only on Builders. */
  builder: string | null
}

export function readPermitsLink(params: URLSearchParams): PermitsLink {
  const builders = params.get(VIEW) === 'builders'
  return { builders, market: params.get(VIEW) === 'market', place: PLACE_OF[params.get(VIEW) ?? ''] ?? null, looks: builders && params.get(LOOKS) === '1', city: permitCity(params.get(CITY))?.name ?? null, builder: builders ? (params.get(BUILDER) ?? '').trim() || null : null }
}

/**
 * The view an address asks of a tab that is already open (finding 870). The tab reads its view from the address
 * once, when it opens, and writes the address from the view after that, so a link pressed inside it, or the
 * browser's Back, moved the address and the tab wrote it straight back. A view the address names is the view.
 * An address that names none leaves alone a view that never rides it (the skim, the ledger, the map), and sends
 * one that does ride it `home`, since the address no longer says it.
 */
export function permitsViewAsked<V extends string>(link: PermitsLink, view: V, home: V): V | 'builders' | 'market' | PermitsLinkPlace {
  if (link.builders) return 'builders'
  if (link.market) return 'market'
  if (link.place) return link.place
  return permitsLinkViewOf(view) ? home : view
}

/** Builders with the **Looks like a customer** chip on, in a city when one is named. */
export function lookAlikesHref(city: string | null | undefined): string {
  const params = new URLSearchParams({ tab: 'permits', [VIEW]: 'builders', [LOOKS]: '1' })
  const named = permitCity(city)?.name
  if (named) params.set(CITY, named)
  return `/prospects?${params.toString()}`
}

/** A company's profile: Builders, with the name's key. It reads every city, so it names none. */
export function builderProfileHref(builderKey: string): string {
  return `/prospects?${new URLSearchParams({ tab: 'permits', [VIEW]: 'builders', [BUILDER]: builderKey }).toString()}`
}

/** The source Pursue writes on a lead it makes from a permit (`leadFromPermit`). */
export const PERMIT_LEAD_SOURCE = 'A permit'

/**
 * The calling deck's press on a lead that came from a permit (punch list #465, way in 3): its company's
 * profile, by the key its name makes. Null for any other lead, and for a name that makes no key.
 */
export function leadProfileHref(lead: { source?: string | null; company_name?: string | null }): string | null {
  if ((lead.source ?? '').trim() !== PERMIT_LEAD_SOURCE) return null
  const key = builderKeyOf(lead.company_name)
  return key ? builderProfileHref(key) : null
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
 * drops the key. The chip and an open profile stay only on Builders. The city is dropped either
 * way: the tab took it when it opened.
 */
export function permitsLinkForView(params: URLSearchParams, view: PermitsLinkView | null): URLSearchParams {
  const next = new URLSearchParams(params)
  next.delete(CITY)
  if (view) next.set(VIEW, view)
  else next.delete(VIEW)
  if (view !== 'builders') {
    next.delete(LOOKS)
    next.delete(BUILDER)
  }
  return next
}

/** The address with the **Looks like a customer** chip on or off. */
export function permitsLinkWithLooks(params: URLSearchParams, on: boolean): URLSearchParams {
  const next = new URLSearchParams(params)
  if (on) next.set(LOOKS, '1')
  else next.delete(LOOKS)
  return next
}

/**
 * The address with a company's profile open, or with it closed (`null`). A profile lives on Builders, so opening
 * one says so. The chip is the list's, so an open profile drops it.
 */
export function permitsLinkWithBuilder(params: URLSearchParams, builderKey: string | null): URLSearchParams {
  const next = new URLSearchParams(params)
  if (builderKey) {
    next.set(VIEW, 'builders')
    next.set(BUILDER, builderKey)
    next.delete(LOOKS)
  } else next.delete(BUILDER)
  return next
}

/** The address with nothing of the Permits tab's own on it: the tab opens on Skim when its name is pressed. */
export function permitsLinkCleared(params: URLSearchParams): URLSearchParams {
  const next = new URLSearchParams(params)
  for (const key of [VIEW, LOOKS, CITY, BUILDER]) next.delete(key)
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
