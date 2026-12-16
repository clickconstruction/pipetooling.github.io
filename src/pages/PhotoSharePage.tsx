import { useEffect, useRef, useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { GC_COMPANY } from '../lib/gc/company'
import { portalShownLang, type PortalLang } from '../lib/gc/portalI18n'
import { downloadFile } from '../lib/materials/photoShare'
import { photoShareRequestUrl, photoShareTokenShape, photoShareView, photoShareWords, readPhotoShareAnswer, type PhotoShareAnswer, type PhotoShareTile, type PhotoShareView } from '../lib/photos/photoSharePage'
import { CARD, HAIR, INK, MUTED, PAPER, PAPER_RED, PORTAL_FONT } from '../lib/portal/portalTheme'
import { staffAwarePublicHeaders } from '../lib/publicFunctionStaffHeaders'
import { PUBLIC_PREVIEW_PARAM, isPreviewFlag } from '../lib/publicViewCounting'
import { APP_CALENDAR_TZ } from '../utils/dateUtils'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string

/** How the page saves one picture: its bytes read from the function, then handed to the browser under a plain name. */
export type PhotoShareSave = (tile: PhotoShareTile) => Promise<void>

const saveByDownload: PhotoShareSave = async (tile) => {
  const res = await fetch(tile.url)
  if (!res.ok) throw new Error('not read')
  const blob = await res.blob()
  downloadFile(new File([blob], tile.fileName, { type: blob.type || 'image/jpeg' }))
}

/**
 * Punch list #501, step 2: `/ph/<link>`, the page a link to a few of a job's photos opens, with no sign-in. It asks
 * `photo-share`'s open door once, which counts the open (a teammate signed in on this browser, or the office's
 * `?preview=1`, is not counted, as on the portals), then draws those photos with their words and a **Save** press
 * each. A link turned off, ended or unknown says so instead. Every word is `photos/photoSharePage.ts`'s.
 *
 * The page shows what was meant to travel and nothing else: the job's name, each photo's own words, the day the link
 * was made and the day it closes. No address, no taker and no way to the rest of the job.
 */
export default function PhotoSharePage({ save = saveByDownload }: { save?: PhotoShareSave }) {
  const { link = '' } = useParams()
  const [params] = useSearchParams()
  const preview = isPreviewFlag(params.get(PUBLIC_PREVIEW_PARAM))
  const lang = portalShownLang('en')
  const [view, setView] = useState<PhotoShareView | null>(null)
  const [attempt, setAttempt] = useState(0)
  // One read per attempt: React's development double run would otherwise count the open twice.
  const asked = useRef<string | null>(null)

  useEffect(() => {
    const key = `${link}:${preview}:${attempt}`
    if (asked.current === key) return
    asked.current = key
    if (!photoShareTokenShape(link)) {
      setView(photoShareView({ kind: 'off', why: 'unknown' }, lang, GC_COMPANY.name, APP_CALENDAR_TZ))
      return
    }
    setView(null)
    void (async () => {
      let answer: PhotoShareAnswer | null = null
      try {
        const res = await fetch(photoShareRequestUrl(supabaseUrl, link, preview), { headers: await staffAwarePublicHeaders() })
        answer = readPhotoShareAnswer(await res.json().catch(() => null))
      } catch {
        answer = null
      }
      setView(photoShareView(answer, lang, GC_COMPANY.name, APP_CALENDAR_TZ))
    })()
  }, [link, preview, attempt, lang])

  return (
    <main data-theme="light" data-photo-share style={{ minHeight: '100vh', background: PAPER, color: INK, fontFamily: PORTAL_FONT, padding: '16px 16px 32px', boxSizing: 'border-box' }}>
      <div style={{ maxWidth: 560, margin: '0 auto', display: 'grid', gap: '1rem' }}>
        <div style={{ fontWeight: 700, fontSize: '1.05rem', letterSpacing: '0.01em', paddingBottom: '0.75rem', borderBottom: `1px solid ${HAIR}` }}>{GC_COMPANY.name}</div>
        {view?.step === 'photos' ? (
          <div data-photo-share-step="photos" style={{ display: 'grid', gap: '1rem' }}>
            <div>
              <h1 style={{ margin: 0, fontSize: '1.4rem' }}>{view.head}</h1>
              <p style={{ margin: '0.2rem 0 0', fontSize: '0.9rem', color: MUTED, overflowWrap: 'anywhere' }}>{view.sub}</p>
            </div>
            {view.tiles.map((tile) => (
              <figure key={tile.id} style={{ margin: 0, display: 'grid', gap: '0.4rem' }}>
                <img src={tile.url} alt={tile.alt} loading="lazy" style={{ width: '100%', height: 'auto', minHeight: 120, borderRadius: 8, border: `1px solid ${HAIR}`, background: CARD, display: 'block' }} />
                <figcaption style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.95rem', overflowWrap: 'anywhere' }}>{tile.words}</span>
                  <SavePress tile={tile} label={view.save} lang={lang} save={save} />
                </figcaption>
              </figure>
            ))}
            <p style={{ margin: 0, paddingTop: '0.75rem', borderTop: `1px solid ${HAIR}`, fontSize: '0.85rem', color: MUTED }}>{view.foot}</p>
          </div>
        ) : view ? (
          <div role="alert" data-photo-share-step={view.step} style={{ display: 'grid', gap: '0.35rem', textAlign: 'center', justifyItems: 'center', marginTop: '2rem' }}>
            {view.lines.map((line, i) => (
              <p key={line} style={{ margin: 0, fontSize: i === 0 ? '1rem' : '0.85rem', color: i === 0 ? INK : MUTED }}>
                {line}
              </p>
            ))}
            {view.step === 'failed' ? (
              <button type="button" onClick={() => setAttempt((n) => n + 1)} style={{ minHeight: 44, padding: '0.4rem 1rem', borderRadius: 6, border: 'none', background: INK, color: PAPER, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}>
                {view.retry}
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </main>
  )
}

/** Keep the fallback on the affected photo, so opening the original is a deliberate press. */
function SavePress({ tile, label, lang, save }: { tile: PhotoShareTile; label: string; lang: PortalLang; save: PhotoShareSave }) {
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  async function download() {
    setFailed(false)
    setBusy(true)
    try {
      await save(tile)
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <button
        type="button"
        aria-label={tile.saveLabel}
        disabled={busy}
        onClick={() => void download()}
        style={{ minHeight: 44, minWidth: 64, padding: '0 0.9rem', borderRadius: 6, border: `1px solid ${INK}`, background: 'transparent', color: INK, fontWeight: 600, cursor: busy ? 'default' : 'pointer', fontFamily: 'inherit', opacity: busy ? 0.6 : 1 }}
      >
        {label}
      </button>
      {failed ? (
        <div role="alert" style={{ flexBasis: '100%', display: 'flex', alignItems: 'center', flexWrap: 'wrap', columnGap: 12, fontSize: 14 }}>
          <strong style={{ color: PAPER_RED }}>{photoShareWords(lang, 'downloadFailed')}</strong>
          <a href={tile.url} rel="noopener noreferrer" target="_blank" style={{ color: INK, display: 'inline-flex', alignItems: 'center', minHeight: 44 }}>
            {photoShareWords(lang, 'openOriginal')} ↗
          </a>
        </div>
      ) : null}
    </>
  )
}
