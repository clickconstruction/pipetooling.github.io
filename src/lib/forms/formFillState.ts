/**
 * Fill-on-the-document — pure helpers for the signer's side (Contract Forms PR 3).
 *
 * The signer sees the real page with inputs at the boxes. On a phone a "lens"
 * under the page magnifies the current box and steps through them in the
 * dev-set order. This file decides what the lens shows, how a value displays
 * (masks, sensitive dots), which boxes are asked, and the English / Español
 * chrome strings. No React, no DOM.
 */

import { askedBoxes, formatDigitsWithMask, isFilled, onlyDigits, validateFormValues, type FormBox, type FormSchema, type FormValidationError, type FormValues } from './formSchema'
import { detailProblems } from './formDetails'

export type FillLang = 'en' | 'es'

/** Boxes the overlay renders as inputs (signature is handled by the signing form beneath the page). */
export function fillableBoxes(schema: FormSchema): FormBox[] {
  return askedBoxes(schema).filter((b) => b.type !== 'signature')
}

/** The lens sequence: fillable boxes, skipping "rarely needed" ones unless expanded. */
export function lensSequence(schema: FormSchema, showAdvanced: boolean): FormBox[] {
  return fillableBoxes(schema).filter((b) => showAdvanced || !b.advanced)
}

export function hasAdvancedBoxes(schema: FormSchema): boolean {
  return fillableBoxes(schema).some((b) => b.advanced)
}

export function boxLabel(box: FormBox, lang: FillLang): string {
  return (lang === 'es' && box.labelEs?.trim()) || box.label || box.key
}

export function boxHelp(box: FormBox, lang: FillLang): string | null {
  const h = (lang === 'es' && box.helpEs?.trim()) || box.help || ''
  return h.trim() || null
}

/** What a text / digits box shows when it is not being edited. Sensitive boxes show dots plus the last two. */
export function displayValue(box: FormBox, value: string | boolean | undefined, focused: boolean): string {
  if (typeof value !== 'string' || !value) return ''
  if (box.type === 'digits') {
    const shown = box.mask ? formatDigitsWithMask(value, box.mask) : onlyDigits(value)
    if (box.sensitive && !focused) return maskSensitive(shown)
    return shown
  }
  if (box.sensitive && !focused) return maskSensitive(value)
  return value
}

/** "123-45-6789" → "•••-••-••89": keep separators, hide all but the last two characters. */
export function maskSensitive(shown: string): string {
  const chars = [...shown]
  const alnum = chars.map((c, i) => (/[0-9a-z]/i.test(c) ? i : -1)).filter((i) => i >= 0)
  const keep = new Set(alnum.slice(-2))
  return chars.map((c, i) => (/[0-9a-z]/i.test(c) && !keep.has(i) ? '•' : c)).join('')
}

/** Normalise what the signer typed into a digits box: digits only, capped at the mask length. */
export function acceptDigitsInput(box: FormBox, raw: string): string {
  const digits = onlyDigits(raw)
  const cap = box.mask ? (box.mask.match(/#/g) ?? []).length : 0
  return cap > 0 ? digits.slice(0, cap) : digits
}

/**
 * Toggle a checkbox. In an exactly-one group, checking one clears its
 * siblings; checking an already-checked box in such a group leaves it checked.
 */
export function toggleCheckbox(schema: FormSchema, values: FormValues, key: string): FormValues {
  const box = schema.boxes.find((b) => b.key === key)
  if (!box || box.type !== 'checkbox') return values
  const group = box.group ? schema.groups.find((g) => g.key === box.group) : undefined
  const next: FormValues = { ...values }
  if (group?.exactlyOne) {
    for (const b of schema.boxes) if (b.type === 'checkbox' && b.group === group.key) delete next[b.key]
    next[key] = true
    return next
  }
  if (values[key] === true) delete next[key]
  else next[key] = true
  return next
}

/** Filling one member of a one-of set clears the others (SSN vs EIN). */
export function setOneOfValue(schema: FormSchema, values: FormValues, key: string, value: string): FormValues {
  const box = schema.boxes.find((b) => b.key === key)
  const next: FormValues = { ...values }
  if (value === '') delete next[key]
  else next[key] = value
  if (box?.oneOf && value !== '') {
    for (const b of schema.boxes) if (b.key !== key && b.oneOf === box.oneOf) delete next[b.key]
  }
  return next
}

export type FillProgress = { required: number; requiredDone: number; total: number; done: number }

export function fillProgress(schema: FormSchema, values: FormValues): FillProgress {
  const boxes = fillableBoxes(schema)
  const groups = new Map(schema.groups.map((g) => [g.key, g]))
  const oneOfs = new Map(schema.oneOfs.map((o) => [o.key, o]))
  let required = 0
  let requiredDone = 0
  let done = 0
  const seenSets = new Set<string>()
  for (const b of boxes) {
    const filled = isFilled(values[b.key])
    if (filled) done++
    if (b.type === 'checkbox' && b.group) {
      const g = groups.get(b.group)
      if (g?.required && !seenSets.has(`g:${g.key}`)) {
        seenSets.add(`g:${g.key}`)
        required++
        if (schema.boxes.some((x) => x.group === g.key && values[x.key] === true)) requiredDone++
      }
      continue
    }
    if (b.oneOf) {
      const o = oneOfs.get(b.oneOf)
      if (o?.required && !seenSets.has(`o:${o.key}`)) {
        seenSets.add(`o:${o.key}`)
        required++
        if (schema.boxes.some((x) => x.oneOf === o.key && isFilled(values[x.key]))) requiredDone++
      }
      continue
    }
    if (b.required) {
      required++
      if (filled) requiredDone++
    }
  }
  return { required, requiredDone, total: boxes.length, done }
}

/** Validation messages keyed for display: box errors on the box, set errors on their members. */
export function errorsByBox(schema: FormSchema, values: FormValues): Record<string, string> {
  const out: Record<string, string> = {}
  const errs: FormValidationError[] = validateFormValues(schema, values)
  for (const e of errs) {
    if (schema.boxes.some((b) => b.key === e.key)) out[e.key] = out[e.key] ?? e.message
    else {
      for (const b of schema.boxes) if ((b.group === e.key || b.oneOf === e.key) && !out[b.key]) out[b.key] = e.message
    }
  }
  return out
}

/**
 * Everything the page marks before a signing goes (punch list #452): what must be filled, and an answer whose shape
 * is wrong for what its box is about, an email with no @ or half an address. The first says why when both apply.
 */
export function fillErrors(schema: FormSchema, values: FormValues, lang: FillLang = 'en'): Record<string, string> {
  return { ...detailProblems(schema, values, lang), ...errorsByBox(schema, values) }
}

/** How many boxes the hold's line names before it says how many more there are. */
export const HOLD_LINE_NAMES = 3

export function isRequiredBox(schema: FormSchema, box: FormBox): boolean {
  if (box.required) return true
  if (box.group) return schema.groups.find((g) => g.key === box.group)?.required ?? false
  if (box.oneOf) return schema.oneOfs.find((o) => o.key === box.oneOf)?.required ?? false
  return false
}

/** One line of **Check your answers**: what was asked, what was answered, and the box a press on Change goes to. */
export type ReviewRow = { key: string; label: string; value: string; missing: boolean }

/**
 * The answers as a list to read before signing (punch list #452). The page is small on a phone, so this is where a
 * signer sees what they typed. A row is drawn for every answer given and for everything still needed, and never for
 * an empty line that may stay empty. A set of tick boxes is one row. A sensitive answer stays dots.
 */
export function reviewRows(schema: FormSchema, values: FormValues, lang: FillLang): ReviewRow[] {
  const rows: ReviewRow[] = []
  const seen = new Set<string>()
  for (const b of fillableBoxes(schema)) {
    if (b.type === 'checkbox' && b.group) {
      if (seen.has(`g:${b.group}`)) continue
      seen.add(`g:${b.group}`)
      const g = schema.groups.find((x) => x.key === b.group)
      const members = schema.boxes.filter((x) => x.type === 'checkbox' && x.group === b.group)
      const ticked = members.filter((m) => values[m.key] === true)
      if (ticked.length === 0 && !g?.required) continue
      rows.push({ key: (ticked[0] ?? b).key, label: g?.label || boxLabel(b, lang), value: ticked.map((m) => boxLabel(m, lang)).join(', '), missing: ticked.length === 0 })
      continue
    }
    if (b.oneOf) {
      const o = schema.oneOfs.find((x) => x.key === b.oneOf)
      const members = schema.boxes.filter((x) => x.oneOf === b.oneOf)
      const anyFilled = members.some((m) => isFilled(values[m.key]))
      if (!isFilled(values[b.key])) {
        if (anyFilled || !o?.required || seen.has(`o:${b.oneOf}`)) continue
        seen.add(`o:${b.oneOf}`)
        rows.push({ key: b.key, label: o.label || boxLabel(b, lang), value: '', missing: true })
        continue
      }
    }
    const v = values[b.key]
    const filled = isFilled(v)
    const required = isRequiredBox(schema, b)
    if (!filled && !required) continue
    const value = b.type === 'checkbox' ? (v === true ? fillString(lang, 'yes') : '') : displayValue(b, v, false)
    rows.push({ key: b.key, label: boxLabel(b, lang), value, missing: !filled })
  }
  return rows
}

/**
 * The page read larger on a phone (punch list #453): twice the size that fits the screen, so a letter page's print is
 * about its size on paper, and never past the 1.6 px/pt the fit itself stops at. The page then pans inside its frame.
 */
export function largePageScale(fit: number): number {
  return Math.min(1.6, Math.max(fit, fit * 2))
}

/** Fit a page to a container width; never upscale past 1.6 px/pt. */
export function fitScale(containerWidth: number, pageWidth: number): number {
  if (!(containerWidth > 0) || !(pageWidth > 0)) return 1
  return Math.min(1.6, Math.max(0.3, (containerWidth - 2) / pageWidth))
}

const STRINGS: Record<FillLang, Record<string, string>> = {
  en: {
    officeRegion: 'This part is completed by the office',
    fillTitle: 'Fill in this form',
    fillIntro: 'Type into the boxes on the page. What you enter goes onto this form and nowhere else.',
    lensIntro: 'Tap a box on the form, or use Next.',
    next: 'Next',
    back: 'Back',
    of: 'of',
    required: 'required',
    optional: 'optional',
    rarelyNeeded: 'Rarely needed',
    showRarely: 'Show rarely-needed lines',
    hideRarely: 'Hide rarely-needed lines',
    progress: '{done} of {total} filled',
    sensitiveNote: 'Shown as dots once you leave this box. It goes onto this form only.',
    checkOne: 'Pick one',
    signHeading: 'Sign this form',
    agree: 'I have read this form and my answers are true and correct.',
    disclosure: 'By signing, you certify the information on this form.',
    submit: 'Sign and submit',
    fixFirst: 'Please complete the highlighted boxes first.',
    fixFirstNamed: 'Please complete these first: {boxes}.',
    andMore: 'and {n} more',
    onThePage: 'on the page',
    language: 'Español',
    pinch: 'Pinch to zoom the page.',
    signatureHere: 'Your signature will appear here',
    skip: 'Skip',
    done: 'Done',
    yes: 'Yes',
    filledAhead: 'We filled this in. Change it if it is wrong.',
    checkAnswers: 'Check my answers',
    checkTitle: 'Check your answers',
    checkIntro: 'This is what goes onto the form. Press Change to fix a line.',
    checkEmpty: 'Nothing is filled in yet.',
    change: 'Change',
    needed: 'Still needed',
    stillNeeded: '{n} still needed',
    street: 'Street',
    suite: 'Suite or unit',
    city: 'City',
    state: 'State',
    zip: 'ZIP',
    country: 'Country',
    addressTap: 'Press to fill in the address',
    readWords: 'Read the words',
    readLarger: 'Read the page larger',
    wholePage: 'Back to the whole page',
    largerNote: 'Drag to move across the page.',
    hideWords: 'Hide the words',
    wordsNote: 'The same words as the page below, in type a phone can read.',
  },
  es: {
    officeRegion: 'Esta parte la completa la oficina',
    fillTitle: 'Complete este formulario',
    fillIntro: 'Escriba en las casillas de la página. Lo que ingrese va a este formulario y a ningún otro lugar.',
    lensIntro: 'Toque una casilla en el formulario o use Siguiente.',
    next: 'Siguiente',
    back: 'Atrás',
    of: 'de',
    required: 'obligatorio',
    optional: 'opcional',
    rarelyNeeded: 'Rara vez necesario',
    showRarely: 'Mostrar líneas rara vez necesarias',
    hideRarely: 'Ocultar líneas rara vez necesarias',
    progress: '{done} de {total} completadas',
    sensitiveNote: 'Se muestra con puntos al salir de esta casilla. Solo va a este formulario.',
    checkOne: 'Elija una',
    signHeading: 'Firme este formulario',
    agree: 'He leído este formulario y mis respuestas son verdaderas y correctas.',
    disclosure: 'Al firmar, usted certifica la información de este formulario.',
    submit: 'Firmar y enviar',
    fixFirst: 'Primero complete las casillas marcadas.',
    fixFirstNamed: 'Primero complete: {boxes}.',
    andMore: 'y {n} más',
    onThePage: 'en la página',
    language: 'English',
    pinch: 'Pellizque para ampliar la página.',
    signatureHere: 'Su firma aparecerá aquí',
    skip: 'Omitir',
    done: 'Listo',
    yes: 'Sí',
    filledAhead: 'Lo llenamos nosotros. Cámbielo si está mal.',
    checkAnswers: 'Revisar mis respuestas',
    checkTitle: 'Revise sus respuestas',
    checkIntro: 'Esto es lo que va en el formulario. Oprima Cambiar para corregir una línea.',
    checkEmpty: 'Todavía no hay nada lleno.',
    change: 'Cambiar',
    needed: 'Falta',
    stillNeeded: 'Faltan {n}',
    street: 'Calle',
    suite: 'Suite o unidad',
    city: 'Ciudad',
    state: 'Estado',
    zip: 'Código postal',
    country: 'País',
    addressTap: 'Oprima para llenar la dirección',
    readWords: 'Leer el texto',
    readLarger: 'Ver la página más grande',
    wholePage: 'Volver a la página completa',
    largerNote: 'Arrastre para moverse por la página.',
    hideWords: 'Ocultar el texto',
    wordsNote: 'El mismo texto de la página de abajo, en letra que se lee en un teléfono.',
  },
}

export function fillString(lang: FillLang, key: string, vars?: Record<string, string | number>): string {
  let s = STRINGS[lang][key] ?? STRINGS.en[key] ?? key
  for (const [k, v] of Object.entries(vars ?? {})) s = s.replace(`{${k}}`, String(v))
  return s
}

/**
 * The line that holds a signing, naming the boxes it waits on (finding 528). It read *Please complete the highlighted
 * boxes first*, and on a phone the page is small: the boxes are marked on a page the signer has to pinch to read.
 * The line now says which, in the order **Check your answers** lists them: a box still needed, or one whose answer
 * has the wrong shape. Three are named and the rest are counted. With none to name it says what it said before.
 */
export function holdLineWords(schema: FormSchema, values: FormValues, lang: FillLang): string {
  const marked = fillErrors(schema, values, lang)
  const names: string[] = []
  for (const row of reviewRows(schema, values, lang)) {
    if ((row.missing || marked[row.key]) && !names.includes(row.label)) names.push(row.label)
  }
  if (names.length === 0) return fillString(lang, 'fixFirst')
  const shown = names.slice(0, HOLD_LINE_NAMES)
  const more = names.length - shown.length
  const boxes = more > 0 ? `${shown.join(', ')}, ${fillString(lang, 'andMore', { n: more })}` : shown.join(', ')
  return fillString(lang, 'fixFirstNamed', { boxes })
}

/** A value as nothing: not given, an empty box, or a tick that is off. */
function emptyAnswer(v: FormValues[string] | undefined): boolean {
  return v === undefined || v === null || v === false || (typeof v === 'string' && v.trim() === '')
}

/**
 * True once the signer has given the form an answer of their own: a box, a tick or a picked day that is not as the
 * page opened it (finding 557). `seeded` is what the office or the roster filled in ahead, which a reload brings
 * back. A tick, a picked day or a choice is not typed words, so the page-wide watch for typed words never saw them,
 * and the app could reload a half-filled form by itself after five minutes out of sight.
 */
export function signerGaveAnAnswer(values: FormValues, seeded: FormValues = {}): boolean {
  const keys = new Set([...Object.keys(values), ...Object.keys(seeded)])
  for (const key of keys) {
    const now = values[key]
    const before = seeded[key]
    if (emptyAnswer(now) && emptyAnswer(before)) continue
    if (now !== before) return true
  }
  return false
}
