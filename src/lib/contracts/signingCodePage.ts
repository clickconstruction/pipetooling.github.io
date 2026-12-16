/**
 * The page a signing code opens (punch list #458, step 5): what it says and what it does with each answer. A person
 * scans a Leader's code and lands here with no login. The page says who asked and what they ask, takes a full name
 * and a company behind a quiet line, and hands on to the signing page that every paper uses. The email or the mobile
 * the signed copy goes to is asked there, after the paper is read (punch list #471, step 3): `signReachCheck` and
 * `signReachPart` are that page's side of it. Its head, the paper's card and the three steps are the owner's pick
 * of 2026-12-01.
 *
 * The page reads in English or Spanish. A code that does not work says one thing, *This code has ended*, and names no
 * paper, no site and nobody. The rules of what a walk-up must give are the function's own (`walkUpEntry`,
 * `supabase/functions/_shared/signingCode.ts`), so the page refuses a box in the words the function would.
 *
 * Pure: no React, no network. The calls are `signingCodePageIo.ts` and the page is `pages/SigningCodePage.tsx`.
 */
import { refusalPhone } from '../portal/portalFailure'
import { SIGNING_CODE_PATH, SIGNING_CODE_SHORT_PATH, SIGNING_CODE_WORDS, signerReach, walkUpEntry, type WalkUpBody, type WalkUpBox } from '../../../supabase/functions/_shared/signingCode'

export { SIGNING_CODE_PATH, SIGNING_CODE_SHORT_PATH, signerReach, walkUpEntry }
export type { WalkUpBody, WalkUpBox }

/** The languages the page reads in. */
export type CodeLang = 'en' | 'es'

/** The page's words in one language. */
export interface CodePageWords {
  /** The press that turns the page to the other language. */
  other: string
  loading: string
  ended: string
  endedHint: string
  /** *Morgan Hale is showing you this code and asks you to sign*, then the paper's name. */
  askNamed: (who: string) => string
  /** The same line when the app has no name for whoever shows the code. */
  ask: string
  /** The head line of the page: *Morgan asked you to sign*, true of a code on a screen and of a printed one. */
  askedNamed: (first: string) => string
  first: string
  /** The card under the paper's name: how long it reads, when the page knows, and that no account is needed. */
  minutes: (n: number) => string
  noAccount: string
  /** The three steps, one word each so each sits on one line beside its number, and what a screen reader calls the row. */
  steps: readonly [string, string, string]
  stepsLabel: string
  /** The quiet line that opens the company's box. */
  companyAdd: string
  /** The one question over the email or the mobile, its two choices, and what the pair is called. */
  copyAsk: string
  byEmail: string
  byMobile: string
  /** Under the box when a mobile is given: a mobile gets no copy. */
  mobileHint: string
  /** The line over the button, beside the lock. */
  lock: string
  name: string
  company: string
  companyHint: string
  /** Asked only when the paper prints the signer's title. */
  title: string
  email: string
  mobile: string
  reachHint: string
  go: string
  going: string
  /** The band on a page opened on our own phone, to hand over. */
  inPersonNamed: (who: string) => string
  inPerson: string
  box: Record<WalkUpBox, string>
  full: string
  /** The same, naming who to ask, on a page that already names them (finding 1016). */
  fullNamed: (who: string) => string
  /** Under the full line on a page that opens full: someone mid-paper still gets back to it (punch list #458). */
  fullBack: string
  alreadySigned: string
  notReady: string
  slow: string
}


/**
 * The narrowest row, in CSS pixels, that holds the three steps side by side with each word on one line beside its
 * number. *Nombre*, *Leer* and *Firmar* need 272 at the row's own sizes, measured in Chrome at 13px.
 */
export const STEPS_ROW_MIN_WIDTH = 280

/**
 * Whether the row of three steps draws each number over its word. A row narrower than the three words need (a
 * phone under 375 wide) stacks all three, so no word breaks and the three stay one height. A row not measured yet
 * draws side by side.
 */
export function stepsStack(rowWidth: number | null): boolean {
  return rowWidth !== null && rowWidth < STEPS_ROW_MIN_WIDTH
}

export const CODE_PAGE_WORDS: Record<CodeLang, CodePageWords> = {
  en: {
    other: 'Español',
    loading: 'Loading…',
    ended: SIGNING_CODE_WORDS.ended,
    endedHint: SIGNING_CODE_WORDS.endedHint,
    askNamed: (who) => `${who} is showing you this code and asks you to sign`,
    ask: 'You are asked to sign',
    askedNamed: (first) => `${first} asked you to sign`,
    first: 'First, say who you are. It goes on the paper.',
    minutes: (n) => (n === 1 ? 'About 1 minute to read.' : `About ${n} minutes to read.`),
    noAccount: 'No account needed.',
    steps: ['Name', 'Read', 'Sign'],
    stepsLabel: 'The three steps',
    companyAdd: 'Signing for a company? Add it',
    copyAsk: 'Where should your signed copy go?',
    byEmail: 'Email',
    byMobile: 'Mobile instead',
    mobileHint: 'A mobile gets no copy. Ask for one after you sign.',
    lock: 'Used only to send your copy and to show who signed. Nobody texts or calls you.',
    name: 'Your full name',
    company: 'Your company',
    companyHint: 'Leave the company empty if you sign for yourself.',
    title: 'Your title',
    email: 'Your email',
    mobile: 'Your mobile number',
    reachHint: 'Give one of the two. Your signed copy goes to the email. Nobody texts you.',
    go: 'Read the paper',
    going: 'Opening the paper…',
    // *Device*, not *phone*: the page is handed over on a computer too, and cannot tell which it is on (finding 723).
    inPersonNamed: (who) => `You are on ${who}’s device. Sign here, then hand it back.`,
    inPerson: 'You are on our device. Sign here, then hand it back.',
    box: { name: SIGNING_CODE_WORDS.name, reach: SIGNING_CODE_WORDS.reach, email: SIGNING_CODE_WORDS.email, mobile: SIGNING_CODE_WORDS.mobile, title: SIGNING_CODE_WORDS.title },
    full: SIGNING_CODE_WORDS.full,
    fullNamed: (who) => `This code has made every paper it can. Ask ${who} for a new one.`,
    fullBack: 'Type your name the same way to get back to your paper.',
    alreadySigned: SIGNING_CODE_WORDS.alreadySigned,
    notReady: 'This paper cannot be signed right now. Tell the person who showed you the code.',
    slow: 'Too many tries. Wait a minute and try again.',
  },
  es: {
    other: 'English',
    loading: 'Cargando…',
    ended: 'Este código ya terminó.',
    endedHint: 'Pida uno nuevo a la persona que se lo mostró.',
    askNamed: (who) => `${who} le muestra este código y le pide firmar`,
    ask: 'Se le pide firmar',
    askedNamed: (first) => `${first} le pidió firmar`,
    first: 'Primero, diga quién es. Va en el documento.',
    minutes: (n) => (n === 1 ? 'Cerca de 1 minuto de lectura.' : `Cerca de ${n} minutos de lectura.`),
    noAccount: 'No necesita una cuenta.',
    steps: ['Nombre', 'Leer', 'Firmar'],
    stepsLabel: 'Los tres pasos',
    companyAdd: '¿Firma por una empresa? Agréguela',
    copyAsk: '¿A dónde enviamos su copia firmada?',
    byEmail: 'Correo',
    byMobile: 'Mejor celular',
    mobileHint: 'A un celular no se envía copia. Pida una después de firmar.',
    lock: 'Solo se usa para enviarle su copia y para mostrar quién firmó. Nadie le escribe ni le llama.',
    name: 'Su nombre completo',
    company: 'Su empresa',
    companyHint: 'Deje la empresa vacía si firma por usted mismo.',
    title: 'Su cargo',
    email: 'Su correo electrónico',
    mobile: 'Su número de celular',
    reachHint: 'Dé uno de los dos. Su copia firmada va al correo. Nadie le envía mensajes de texto.',
    go: 'Leer el documento',
    going: 'Abriendo el documento…',
    inPersonNamed: (who) => `Está en el dispositivo de ${who}. Firme aquí y devuélvalo.`,
    inPerson: 'Está en nuestro dispositivo. Firme aquí y devuélvalo.',
    box: {
      name: 'Escriba su nombre completo.',
      reach: 'Escriba un correo electrónico o un número de celular.',
      email: 'Ese correo electrónico no se ve bien.',
      mobile: 'Ese número de celular no se ve bien. Escriba los diez dígitos.',
      title: 'Escriba su cargo. El documento lo muestra.',
    },
    full: 'Este código ya hizo todos los documentos que puede. Pida uno nuevo a la persona que se lo mostró.',
    fullNamed: (who) => `Este código ya hizo todos los documentos que puede. Pida uno nuevo a ${who}.`,
    fullBack: 'Escriba su nombre de la misma manera para volver a su documento.',
    alreadySigned: 'Usted ya firmó este documento. No se necesita nada más de usted.',
    notReady: 'Este documento no se puede firmar ahora. Avísele a la persona que le mostró el código.',
    slow: 'Demasiados intentos. Espere un minuto y vuelva a intentar.',
  },
}

/** The code's token from the page's address: `?c=<token>`, trimmed. '' when there is none. */
export function codeTokenFromSearch(search: string): string {
  return (new URLSearchParams(search).get('c') ?? '').trim()
}

/**
 * The code's token from either address the page answers (punch list #471, step 2): the short one a code is drawn
 * with, `/g/s/<token>`, or `?c=<token>` on `/contract/code`, which every code made before v2.9162 carries. The short
 * address stays in the bar, so loading the page again asks the network again on a phone that holds an older copy of
 * the app. '' when the address holds none.
 */
export function codeTokenFromAddress(pathname: string, search: string): string {
  const short = new RegExp(`^${SIGNING_CODE_SHORT_PATH}/([^/]+)/?$`, 'i').exec(pathname)?.[1]
  if (short) {
    try {
      return decodeURIComponent(short).trim()
    } catch {
      return ''
    }
  }
  return codeTokenFromSearch(search)
}

/** True when the page was opened on our own phone, to hand over: `&inperson=1`, as the signing page reads it. */
export function codeInPersonFromSearch(search: string): boolean {
  return new URLSearchParams(search).get('inperson') === '1'
}

/** What the first page shows of a code that works. */
export interface CodePageFacts {
  company: string
  shownBy: string | null
  documentName: string
  documentNameEs: string | null
  /** True when the paper prints the signer's title: the page then asks for one. */
  asksTitle: boolean
  /** True when the code has made every paper it may (punch list #458): the page says so as it opens and keeps the name box. */
  full: boolean
}

const word = (v: unknown): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '')

/** The function's answer as the page's facts, or null when it names no paper. */
export function codePageFacts(json: unknown): CodePageFacts | null {
  const bag = (typeof json === 'object' && json !== null ? json : {}) as Record<string, unknown>
  const documentName = word(bag.document_name)
  if (!documentName) return null
  return { company: word(bag.company), shownBy: word(bag.shown_by) || null, documentName, documentNameEs: word(bag.document_name_es) || null, asksTitle: bag.asks_title === true, full: bag.full === true }
}

/** The paper's name in the page's language: its Spanish name when the library keeps one. */
export function codePaperName(facts: CodePageFacts, lang: CodeLang): string {
  return lang === 'es' && facts.documentNameEs ? facts.documentNameEs : facts.documentName
}

/** The line over the paper's name: who shows the code and what they ask. */
export function codeAskLine(facts: CodePageFacts, lang: CodeLang): string {
  const words = CODE_PAGE_WORDS[lang]
  return facts.shownBy ? words.askNamed(facts.shownBy) : words.ask
}

/** The first word of a name: the name a signer knows the person by. '' for none. */
export function firstNameOf(full: string | null | undefined): string {
  return word(full).split(' ')[0] ?? ''
}

/**
 * The page's head line, under the company: *Morgan asked you to sign*. It is true of a code shown on a screen and of
 * one printed on paper, where nobody is showing anything (finding 762's page). With no name: *You are asked to sign*.
 */
export function codeAskedLine(facts: CodePageFacts, lang: CodeLang): string {
  const words = CODE_PAGE_WORDS[lang]
  const first = firstNameOf(facts.shownBy)
  return first ? words.askedNamed(first) : words.ask
}

/** How fast a paper is read, in words a minute: the pace the card's minutes are worked out at. */
export const READ_WORDS_A_MINUTE = 200

/**
 * The minutes a paper takes to read, from its own words: about 200 words a minute, rounded up, never under 1. Null
 * for no words, since a page that does not hold the paper's words says no minutes and never guesses.
 */
export function readMinutesOfWords(text: string | null | undefined): number | null {
  const count = word(text) ? word(text).split(' ').length : 0
  return count > 0 ? Math.max(1, Math.ceil(count / READ_WORDS_A_MINUTE)) : null
}

/** The line under the paper's name on its card: the minutes when they are known, and that no account is needed. */
export function codePaperCardLine(minutes: number | null | undefined, lang: CodeLang): string {
  const words = CODE_PAGE_WORDS[lang]
  return minutes != null && minutes >= 1 ? `${words.minutes(Math.round(minutes))} ${words.noAccount}` : words.noAccount
}

/** Where the signed copy goes: the page asks for one of the two, in one box. */
export type CodeReach = 'email' | 'mobile'

/**
 * What the page posts for the one box: the email or the mobile, and the other empty. The same two values the
 * function has always been sent, one of them.
 */
export function codeReachEntry(reach: CodeReach, value: string): { email: string; mobile: string } {
  return reach === 'email' ? { email: value, mobile: '' } : { email: '', mobile: value }
}

/**
 * The signing page's own check of the one box, before anything is sent (punch list #471, step 3): the box a signer
 * must mend, or null when it reads right. The rule is the function's (`signerReach`), so the page refuses a box in
 * the words the function would.
 */
export function signReachCheck(reach: CodeReach, value: string): 'reach' | 'email' | 'mobile' | null {
  const read = signerReach(codeReachEntry(reach, value))
  return read.ok ? null : read.box
}

/** What the signing page adds to a signature for a paper that asked: the email or the mobile, never both. */
export function signReachPart(reach: CodeReach, value: string): { signerEmail: string } | { signerMobile: string } {
  return reach === 'email' ? { signerEmail: value.trim() } : { signerMobile: value.trim() }
}

/** The box a signing's refusal names (`bad_reach`), or null for an answer that names none. */
export function signReachBoxOf(json: unknown): 'reach' | 'email' | 'mobile' | null {
  const bag = (typeof json === 'object' && json !== null ? json : {}) as Record<string, unknown>
  if (bag.code !== 'bad_reach') return null
  return bag.box === 'email' || bag.box === 'mobile' ? bag.box : 'reach'
}

/** The choice a refusal turns the switch to: a mark on the email or the mobile shows that box. Else as it was. */
export function codeReachOfMark(marked: WalkUpBox | null, reach: CodeReach): CodeReach {
  return marked === 'email' || marked === 'mobile' ? marked : reach
}

/**
 * What the code's page hands the signing page when it sends a signer on, kept in the tab's own history: that they
 * came from a code, and the name as they gave it. The signing page lights its third step and may say that name
 * under its box. It never fills the box: the typed name is the signature's own act.
 */
export interface CodeHandOver {
  fromCode: true
  givenName: string
}

export function codeHandOver(name: string): CodeHandOver {
  return { fromCode: true, givenName: word(name) }
}

/** The hand-over as the signing page reads it off the tab's history, or null for a signer who came by a link. */
export function codeHandOverOf(state: unknown): CodeHandOver | null {
  const bag = (typeof state === 'object' && state !== null ? state : {}) as Record<string, unknown>
  return bag.fromCode === true ? { fromCode: true, givenName: word(bag.givenName) } : null
}

/** The signing page's name box, in the page's language: its label, what it is for, and the name as it was given. */
export const SIGN_NAME_WORDS: Record<CodeLang, { label: string; hint: string; asGiven: (name: string) => string }> = {
  en: { label: 'Your full name', hint: 'This is the name the paper is signed with.', asGiven: (name) => `As you gave it: ${name}` },
  es: { label: 'Su nombre completo', hint: 'Con este nombre se firma el documento.', asGiven: (name) => `Como lo dio: ${name}` },
}

/** The words under the signing page's name label: what the box is for, and the given name when there is one. */
export function signNameHint(lang: CodeLang, handOver: CodeHandOver | null): string {
  const words = SIGN_NAME_WORDS[lang]
  return handOver?.givenName ? `${words.hint} ${words.asGiven(handOver.givenName)}` : words.hint
}

/**
 * What the page says when the code has made every paper it may (finding 1016). The page of a live code already names
 * who made it, as a printed sheet does (*Questions? Ask …*), so the line names them too. A sheet on a wall has no
 * *person who showed it* standing by. With no name on the page it says the function's own words.
 */
export function codeFullLine(facts: CodePageFacts | null, lang: CodeLang): string {
  const words = CODE_PAGE_WORDS[lang]
  return facts?.shownBy ? words.fullNamed(facts.shownBy) : words.full
}

/** The band of a page opened on our own phone. */
export function codeInPersonLine(facts: CodePageFacts | null, lang: CodeLang): string {
  const words = CODE_PAGE_WORDS[lang]
  return facts?.shownBy ? words.inPersonNamed(facts.shownBy) : words.inPerson
}

/**
 * A code that has ended. It carries the office's number when the answer gave one (punch list #471, step 4), and the
 * page then offers **Call the office**. It still names no paper, no site and nobody.
 */
export type CodeEnded = { kind: 'ended'; phone?: string }

/** The *ended* landing for an answer: with the office's number when the answer holds one, bare when it holds none. */
export function codeEnded(json: unknown): CodeEnded {
  const phone = refusalPhone(json)
  return phone ? { kind: 'ended', phone } : { kind: 'ended' }
}

/**
 * Where the first read lands the page: on the boxes, on *ended*, on a paper that cannot be signed now, or on a
 * failure the public pages' own voice words (`failed`, with the status for it).
 */
export type CodeLoad = { kind: 'facts'; facts: CodePageFacts } | CodeEnded | { kind: 'notReady' } | { kind: 'slow' } | { kind: 'failed'; status: number }

const codeOf = (json: unknown): string => word((typeof json === 'object' && json !== null ? (json as Record<string, unknown>) : {}).code)

export function codeLoad(status: number, json: unknown): CodeLoad {
  if (status === 200) {
    const facts = codePageFacts(json)
    return facts ? { kind: 'facts', facts } : { kind: 'failed', status: 500 }
  }
  if (status === 410 || status === 404) return codeEnded(json)
  if (status === 409 && codeOf(json) === 'paper_not_ready') return { kind: 'notReady' }
  if (status === 429) return { kind: 'slow' }
  return { kind: 'failed', status }
}

/**
 * The signing page's path for a link the function made, on this page's own origin: `/contract/accept?t=<token>`, with
 * `&inperson=1` when our own phone was handed over. Null when the answer holds no signing link.
 */
export function acceptPathOf(acceptUrl: unknown, inPerson: boolean): string | null {
  if (typeof acceptUrl !== 'string') return null
  const at = acceptUrl.indexOf('/contract/accept?')
  if (at < 0) return null
  const token = (new URLSearchParams(acceptUrl.slice(acceptUrl.indexOf('?', at) + 1)).get('t') ?? '').trim()
  if (!token) return null
  return `/contract/accept?t=${encodeURIComponent(token)}${inPerson ? '&inperson=1' : ''}`
}

/** What a press of **Read the paper** came back as. */
export type CodeAnswer =
  | { kind: 'go'; path: string }
  | { kind: 'box'; box: WalkUpBox }
  | CodeEnded
  | { kind: 'signed' }
  | { kind: 'full' }
  | { kind: 'notReady' }
  | { kind: 'slow' }
  | { kind: 'failed'; status: number }

const BOXES: ReadonlyArray<WalkUpBox> = ['name', 'reach', 'email', 'mobile', 'title']

export function codeAnswer(status: number, json: unknown, inPerson: boolean): CodeAnswer {
  const bag = (typeof json === 'object' && json !== null ? json : {}) as Record<string, unknown>
  const code = codeOf(json)
  if (status === 200) {
    const path = acceptPathOf(bag.accept_url, inPerson)
    return path ? { kind: 'go', path } : { kind: 'failed', status: 500 }
  }
  if (status === 410) return codeEnded(json)
  if (status === 400 && code === 'bad_entry') {
    const box = BOXES.find((b) => b === bag.box)
    return box ? { kind: 'box', box } : { kind: 'failed', status }
  }
  if (status === 409 && code === 'already_signed') return { kind: 'signed' }
  if (status === 409 && code === 'full') return { kind: 'full' }
  if (status === 409 && code === 'paper_not_ready') return { kind: 'notReady' }
  if (status === 429) return { kind: 'slow' }
  return { kind: 'failed', status }
}

/**
 * The mark after a box is typed in (finding 737). A mark is cleared by typing in the box it is on: the red border
 * and the line under it stood until the next press, so a mobile typed to mend *give one of the two* left both boxes
 * red. The pair's mark is on both the email and the mobile, so typing in either clears it. A mark on another box
 * stays.
 */
export function codeMarkAfterTyping(marked: WalkUpBox | null, typedIn: 'name' | 'company' | 'title' | 'email' | 'mobile'): WalkUpBox | null {
  if (marked === null || typedIn === 'company') return marked
  return codeBoxIsMarked(marked, typedIn) ? null : marked
}

/** The box a refusal marks as wrong: the pair marks both the email and the mobile. */
export function codeBoxIsMarked(marked: WalkUpBox | null, box: 'name' | 'email' | 'mobile' | 'title'): boolean {
  return marked === box || (marked === 'reach' && (box === 'email' || box === 'mobile'))
}
