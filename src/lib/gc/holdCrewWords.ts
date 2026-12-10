/**
 * GC mode, punch list #507, PR 3: the hold of an unsigned change order as the people at the work read it, on a
 * trade's look-ahead and on our own crew's Job Mode card. The words and the shape alone, with no import, so a page
 * that only says them does not carry the change order kernel (`changeOrderHolds.ts` exports them too).
 */

/** The languages a trade's page speaks (`portalLang.ts`). */
export type HoldWordsLang = 'en' | 'es'

/**
 * The hold as the people at the work read it, on a trade's look-ahead: what it waits on, the added work by the
 * change order's own description, and the plain order. Never a dollar figure, a number of the change order, or a
 * name: it reads only the status and the description. The description stays as the office wrote it, in either language.
 */
export function changeOrderHoldCrewWords(co: { status: string; description: string }, lang: HoldWordsLang = 'en'): string {
  const what = co.description.trim().replace(/[.\s]+$/, '')
  const customer = co.status === 'sent'
  if (lang === 'es') {
    const waits = customer ? 'Espera la firma del cliente' : 'Espera una orden de cambio que aún no se envía'
    return `${waits}${what ? `: ${what}` : ''}. No empiece el trabajo agregado.`
  }
  const waits = customer ? "Waits on the customer's signature" : 'Waits on a change order we have not sent yet'
  return `${waits}${what ? `: ${what}` : ''}. Do not start the added work.`
}

/** What a trade's page is told of a hold: whose move it is and the added work. Nothing else of the change order leaves. */
export interface LookAheadHold {
  status: 'draft' | 'sent'
  description: string
}
