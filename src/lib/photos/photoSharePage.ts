/**
 * Punch list #501, step 2: the page a link to a few of a job's photos opens, `/ph/<link>`, with no sign-in. The page
 * asks `photo-share`'s open door, which answers the photos and their words, or why the link opens nothing.
 *
 * The answer is the function's (`supabase/functions/_shared/photoShare.ts`, `PhotoShareAnswer`). Its shape is copied
 * here and checked on read, since the page imports nothing from the edge. The words are English and Spanish, as the
 * portal pages' are, and show in English until the portal's Spanish is on (`portalShownLang`). Pure.
 */
import type { PortalLang } from '../gc/portalI18n'

/** Why a link opens nothing, as the open door says it. */
export type PhotoShareOff = 'cut' | 'ended' | 'unknown'

export interface PhotoSharePhoto {
  id: string
  words: string
  url: string
}

/** The open door's answer: the photos, or the reason the link opens nothing. */
export type PhotoShareAnswer = { kind: 'photos'; job: string; sentAt: string; endsAt: string; photos: PhotoSharePhoto[] } | { kind: 'off'; why: PhotoShareOff }

const OFF: readonly PhotoShareOff[] = ['cut', 'ended', 'unknown']

/** The route the app declares for the page. */
export const PHOTO_SHARE_ROUTE_PATH = '/ph/:link'

/** The path a link opens at. */
export function photoSharePath(token: string): string {
  return `/ph/${encodeURIComponent(token)}`
}

/** A link's token as the path carries it: base64url, the function's own rule (`photoShareTokenShape`). */
export function photoShareTokenShape(token: string): boolean {
  return /^[A-Za-z0-9_-]{16,64}$/.test(token)
}

/** The open door's address for a link. The office's preview flag rides along, so its look is not counted. */
export function photoShareRequestUrl(supabaseUrl: string, token: string, preview: boolean): string {
  return `${supabaseUrl.replace(/\/+$/, '')}/functions/v1/photo-share?t=${encodeURIComponent(token)}${preview ? '&preview=1' : ''}`
}

/** A picture's address the page may draw: https, and nothing else. */
function safeUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null
  try {
    return new URL(value).protocol === 'https:' ? value : null
  } catch {
    return null
  }
}

function isoOrNull(value: unknown): string | null {
  return typeof value === 'string' && Number.isFinite(new Date(value).getTime()) ? value : null
}

/** The open door's answer, checked; null when it is not one the page knows. */
export function readPhotoShareAnswer(body: unknown): PhotoShareAnswer | null {
  if (!body || typeof body !== 'object') return null
  const b = body as Record<string, unknown>
  if (b.kind === 'off') return OFF.includes(b.why as PhotoShareOff) ? { kind: 'off', why: b.why as PhotoShareOff } : null
  if (b.kind !== 'photos' || !Array.isArray(b.photos)) return null
  const sentAt = isoOrNull(b.sentAt)
  const endsAt = isoOrNull(b.endsAt)
  const photos: PhotoSharePhoto[] = []
  for (const p of b.photos as unknown[]) {
    if (!p || typeof p !== 'object') continue
    const r = p as Record<string, unknown>
    const url = safeUrl(r.url)
    if (typeof r.id === 'string' && url) photos.push({ id: r.id, words: typeof r.words === 'string' ? r.words.trim() : '', url })
  }
  if (!sentAt || !endsAt || photos.length === 0) return null
  return { kind: 'photos', job: typeof b.job === 'string' ? b.job.trim() : '', sentAt, endsAt, photos }
}

type WordKey = 'one' | 'many' | 'sent' | 'closes' | 'save' | 'noWords' | 'off' | 'askNew' | 'unknown' | 'failed' | 'tryAgain' | 'downloadFailed' | 'openOriginal' | 'reading'

/** Every word the page says, in both languages. The Spanish waits for the portal's reader with the rest. */
export const PHOTO_SHARE_WORDS: Readonly<Record<WordKey, Readonly<Record<PortalLang, string>>>> = {
  one: { en: '1 photo', es: '1 foto' },
  many: { en: '{count} photos', es: '{count} fotos' },
  sent: { en: 'sent {day}', es: 'enviado el {day}' },
  closes: { en: 'This page closes on {day}.', es: 'Esta página se cierra el {day}.' },
  save: { en: 'Save', es: 'Guardar' },
  noWords: { en: 'Photo {n}', es: 'Foto {n}' },
  off: { en: 'This link was turned off.', es: 'Este enlace se desactivó.' },
  askNew: { en: 'Ask {company} for a new one.', es: 'Pida uno nuevo a {company}.' },
  unknown: {
    en: 'This link does not open any photos. Check that it was copied whole.',
    es: 'Este enlace no abre ninguna foto. Revise que se haya copiado completo.',
  },
  failed: { en: 'The photos did not open. Try again in a minute.', es: 'Las fotos no se abrieron. Intente de nuevo en un minuto.' },
  tryAgain: { en: 'Try again', es: 'Intentar de nuevo' },
  downloadFailed: { en: 'Download failed.', es: 'No se pudo descargar la foto.' },
  openOriginal: { en: 'Open original photo', es: 'Abrir foto original' },
  reading: { en: 'Opening the photos…', es: 'Abriendo las fotos…' },
}

export function photoShareWords(lang: PortalLang, key: WordKey, vars: Readonly<Record<string, string>> = {}): string {
  return PHOTO_SHARE_WORDS[key][lang].replace(/\{(\w+)\}/g, (m, k: string) => vars[k] ?? m)
}

/** A day as the page writes it: *December 8*, in the company's own time zone. */
export function photoShareDay(iso: string, lang: PortalLang, timeZone: string): string {
  return new Intl.DateTimeFormat(lang === 'es' ? 'es-US' : 'en-US', { month: 'long', day: 'numeric', timeZone }).format(new Date(iso))
}

export interface PhotoShareTile {
  id: string
  url: string
  /** The photo's own words, or *Photo 2* when it has none. */
  words: string
  /** What a screen reader hears for the picture. */
  alt: string
  /** The press that saves it, with its name: *Save* and what it saves. */
  saveLabel: string
  /** The saved file's name: its place in the set. */
  fileName: string
}

/** What the page shows: the photos; a link that opens nothing; or a read that failed. */
export type PhotoShareView =
  | { step: 'photos'; head: string; sub: string; tiles: PhotoShareTile[]; foot: string; save: string }
  | { step: 'off'; lines: string[] }
  | { step: 'failed'; lines: string[]; retry: string }

/**
 * The page for an answer. Null means the read failed (no answer, or one the page does not know). A link turned off and
 * one that ended read the same.
 */
export function photoShareView(answer: PhotoShareAnswer | null, lang: PortalLang, company: string, timeZone: string): PhotoShareView {
  const w = (key: WordKey, vars: Record<string, string> = {}) => photoShareWords(lang, key, { company, ...vars })
  if (!answer) return { step: 'failed', lines: [w('failed')], retry: w('tryAgain') }
  if (answer.kind === 'off') return answer.why === 'unknown' ? { step: 'off', lines: [w('unknown')] } : { step: 'off', lines: [w('off'), w('askNew')] }
  const n = answer.photos.length
  const sent = w('sent', { day: photoShareDay(answer.sentAt, lang, timeZone) })
  return {
    step: 'photos',
    head: n === 1 ? w('one') : w('many', { count: String(n) }),
    sub: [answer.job, sent].filter(Boolean).join(' · '),
    tiles: answer.photos.map((p, i) => {
      const words = p.words || w('noWords', { n: String(i + 1) })
      return { id: p.id, url: p.url, words, alt: words, saveLabel: `${w('save')}: ${words}`, fileName: `photo-${i + 1}.jpg` }
    }),
    foot: w('closes', { day: photoShareDay(answer.endsAt, lang, timeZone) }),
    save: w('save'),
  }
}
