/**
 * People → HR's link to one person's file: `/people?tab=hr&person=<people.id>[&theme=<id>]`.
 *
 * The address keeps the person while the file is open, and a press on a name in the roster
 * writes it, so the link can be copied from the address bar. A link whose id matches no one
 * the reader can see lands on the roster with one plain line, and keeps its id in the address so
 * the line is still there after the page draws again (finding 503). An id that is a person's
 * login opens that person's file: the dev seat's `find_person` answers the login's id. Pure.
 */

export type HrPersonLink =
  | { kind: 'none' }
  | { kind: 'open'; personId: string }
  /** The id names no one on the roster this reader can see: gone, mistyped, or not theirs to read. */
  | { kind: 'unknown' }

export function readHrPersonLink(
  param: string | null | undefined,
  visiblePersonIds: Iterable<string>,
  /** Each visible person's id by their login's id (`people.account_user_id`), for a link that names the login. */
  personIdByLoginId?: ReadonlyMap<string, string>,
): HrPersonLink {
  const id = (param ?? '').trim()
  if (!id) return { kind: 'none' }
  for (const visible of visiblePersonIds) if (visible === id) return { kind: 'open', personId: id }
  const byLogin = personIdByLoginId?.get(id)
  if (byLogin) return { kind: 'open', personId: byLogin }
  return { kind: 'unknown' }
}

/**
 * What the HR tab remembers between looks at its address, to tell a link that landed from a press of its own
 * (findings 497 and 546). `landedFor` is the address last acted on. `ownWrite` is the person a press on a name is
 * writing to the address, until the address shows it.
 *
 * They are two marks because one was not enough. With one, a press stored its person in the mark, and any look at an
 * address with no person cleared it. The look that follows the list's first draw can run after a press made on that
 * draw, so it cleared the press's mark, and the address the press then wrote read as a link: the file was brought
 * into view and the focus taken from the press. A look at an address with no person now leaves `ownWrite` alone.
 */
export type HrLandingMarks = { landedFor: string | null; ownWrite: string | null }

export const NO_HR_LANDING: HrLandingMarks = { landedFor: null, ownWrite: null }

/** A press on a name: the address is about to say `personId`, by the tab's own hand. `addressPerson` is what it says now. */
export function hrPressMarks(personId: string, addressPerson: string | null): HrLandingMarks {
  // An address that already says this person will not change, so there is no write of the tab's own to wait for.
  return { landedFor: personId, ownWrite: addressPerson === personId ? null : personId }
}

/**
 * A look at the address once the roster is in: the marks to keep, and whether this is a link landing, to be brought
 * into view once. `addressPerson` is the address's own `person`, as written.
 */
export function hrLinkLanding(marks: HrLandingMarks, link: HrPersonLink, addressPerson: string | null): { marks: HrLandingMarks; lands: boolean } {
  if (link.kind === 'none') return { marks: { landedFor: null, ownWrite: marks.ownWrite }, lands: false }
  const own = marks.ownWrite != null && marks.ownWrite === addressPerson
  const lands = !own && marks.landedFor !== addressPerson
  return { marks: { landedFor: link.kind === 'open' ? link.personId : addressPerson, ownWrite: own ? null : marks.ownWrite }, lands }
}

/**
 * The address for the file of `personId`, or for the roster when null. A different person
 * drops `theme`, which belongs to the file it was picked on. Returns a new object.
 */
export function hrPersonParams(prev: URLSearchParams, personId: string | null): URLSearchParams {
  const next = new URLSearchParams(prev)
  next.set('tab', 'hr')
  if (personId) {
    if (next.get('person') !== personId) next.delete('theme')
    next.set('person', personId)
  } else {
    next.delete('person')
    next.delete('theme')
  }
  return next
}

/**
 * Leaving HR for another tab of People: the file's person and theme leave the address with it,
 * so the next tab does not read a roster id as its own `person`. Mutates and returns `params`.
 */
export function dropHrPersonParams(params: URLSearchParams): URLSearchParams {
  params.delete('person')
  params.delete('theme')
  return params
}

export const HR_LINK_UNKNOWN_WORDS = 'No one you can see matches that link. Pick a person from the list.'
