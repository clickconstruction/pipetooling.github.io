/**
 * What a signing form still needs when **Submit signature** is pressed (finding 1050, v2.9540): every missing thing
 * in the page's own order, and the one sentence the toast says about them. The form stopped at the first missing
 * thing and wrote one line over the press, which sat off the screen of a thumb at the bottom of the page.
 *
 * The page's order, top to bottom: the name, the drawing when Draw is chosen, where the signed copy goes when the
 * paper asks, the box to sign electronically when the form has one, and the box that says the paper is agreed.
 */

/** One thing a signing form can still need, named for where it stands on the page. */
export type SignMissing = 'name' | 'drawing' | 'copy' | 'consent' | 'agree'

/** The page's order, top to bottom. */
export const SIGN_MISSING_ORDER: readonly SignMissing[] = ['name', 'drawing', 'copy', 'consent', 'agree']

export type SignFormState = {
  /** The name as it will be signed, trimmed or not. */
  name: string
  mode: 'type' | 'draw'
  /** Whether the pad holds a drawing. Read only when Draw is chosen. */
  drawn: boolean
  /** Whether the page's own check passed: the email or the mobile for the copy. True for a paper that asks nothing. */
  copyGiven: boolean
  /** Whether the form has a box to sign electronically, and whether it is ticked. */
  consentAsked: boolean
  consented: boolean
  agreed: boolean
}

/** Every missing thing, in the page's order. Empty when the form can be sent. */
export function signMissingList(state: SignFormState): SignMissing[] {
  const missing = new Set<SignMissing>()
  if (state.name.trim() === '') missing.add('name')
  if (state.mode === 'draw' && !state.drawn) missing.add('drawing')
  if (!state.copyGiven) missing.add('copy')
  if (state.consentAsked && !state.consented) missing.add('consent')
  if (!state.agreed) missing.add('agree')
  return SIGN_MISSING_ORDER.filter((thing) => missing.has(thing))
}

type MissingWords = {
  lead: string
  and: string
  thing: Record<SignMissing, string>
  /** The two boxes as one thing, when both are unticked: the sentence stays short. */
  bothBoxes: string
}

const WORDS: Record<'en' | 'es', MissingWords> = {
  en: {
    lead: 'Still needed:',
    and: 'and',
    thing: {
      name: 'your full name',
      drawing: 'your drawn signature',
      copy: 'where your copy goes',
      consent: 'a tick to sign electronically',
      agree: 'a tick that you agree',
    },
    bothBoxes: 'a tick in both boxes',
  },
  es: {
    lead: 'Falta:',
    and: 'y',
    thing: {
      name: 'su nombre completo',
      drawing: 'su firma dibujada',
      copy: 'a dónde va su copia',
      consent: 'marcar que firma electrónicamente',
      agree: 'marcar que está de acuerdo',
    },
    bothBoxes: 'marcar las dos casillas',
  },
}

/**
 * The toast's one sentence: every missing thing in the page's order. *Still needed: your full name, where your copy
 * goes and a tick in both boxes.* Null when nothing is missing.
 */
export function signMissingWords(missing: readonly SignMissing[], lang: 'en' | 'es' | undefined): string | null {
  if (missing.length === 0) return null
  const w = WORDS[lang === 'es' ? 'es' : 'en']
  const both = missing.includes('consent') && missing.includes('agree')
  const parts = missing.filter((thing) => !(both && thing === 'agree')).map((thing) => (both && thing === 'consent' ? w.bothBoxes : w.thing[thing]))
  const last = parts[parts.length - 1] ?? ''
  const list = parts.length === 1 ? last : `${parts.slice(0, -1).join(', ')} ${w.and} ${last}`
  return `${w.lead} ${list}.`
}
