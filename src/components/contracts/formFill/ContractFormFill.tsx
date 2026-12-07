import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { useHoldsUnsavedWork } from '../../../hooks/useHoldsUnsavedWork'
import { signerGaveAnAnswer } from '../../../lib/forms/formFillState'
import { PdfPageCanvas } from '../formStudio/PdfPageCanvas'
import { FormFillOverlay, type SignaturePreview } from './FormFillOverlay'
import { pdfRectToScreen, type FormBox, type FormSchema, type FormValues } from '../../../lib/forms/formSchema'
import type { PartyRegion } from '../../../lib/forms/formParties'
import { acceptDigitsInput, boxHelp, boxLabel, displayValue, fillProgress, fillString, fitScale, hasAdvancedBoxes, largePageScale, isRequiredBox, lensSequence, reviewRows, setOneOfValue, toggleCheckbox, type FillLang } from '../../../lib/forms/formFillState'
import { ADDRESS_LINES, composeAddress, detailInputHints, detailOf, formatPhone, splitAddress, type AddressParts } from '../../../lib/forms/formDetails'
import { isFilled } from '../../../lib/forms/formSchema'
import { paperWordsOf } from '../../../lib/forms/paperToForm'
import { useMatchMedia } from '../../../hooks/useMatchMedia'
import { CARD, COPPER, HAIR, INK, MUTED, NOTE_BAND as BAND, PAPER_RED } from '../../../lib/portal/portalTheme'
import { formatErrorMessage } from '../../../utils/errorHandling'

/**
 * Fill on the document (Contract Forms PR 3): the real page rendered with
 * inputs at the dev-placed boxes. On narrow screens a lens under the page
 * magnifies the current box (label, help, input) and steps in order; on wide
 * screens the signer types straight onto the page. Values are owned by the
 * parent (the signing page), which submits them with the signature.
 *
 * Since punch list #452 a box that is about the signer is asked as what it is: a mailing address is a block of six
 * lines at any width, a phone and an email get their own keyboard and the browser's own fill, a value the office
 * filled in ahead says so, and **Check your answers** under the page lists what will go onto the form.
 */

const LENS_QUERY = '(max-width: 760px)'

export function ContractFormFill({
  schema,
  templateUrl,
  values,
  onValuesChange,
  lang,
  onLangChange,
  errors,
  todayLabel,
  signature,
  shadedRegions = [],
  seeded = {},
}: {
  schema: FormSchema
  templateUrl: string
  values: FormValues
  onValuesChange: (next: FormValues) => void
  lang: FillLang
  onLangChange: (lang: FillLang) => void
  errors: Record<string, string>
  todayLabel: string
  signature: SignaturePreview
  /** Two-party forms (v2.2803): the office's regions, hatched and labelled so the signer knows they are not asked. */
  shadedRegions?: PartyRegion[]
  /** What the page opened with, from the office or the roster. A value still as it came says *We filled this in*. */
  seeded?: FormValues
}) {
  const narrow = useMatchMedia(LENS_QUERY)
  // Finding 557: a half-filled form holds the app's own reload off, ticks and picked days too, as the signature forms do.
  useHoldsUnsavedWork(signerGaveAnAnswer(values, seeded), 'Form answers')
  const [pdf, setPdf] = useState<ArrayBuffer | null>(null)
  const [pdfError, setPdfError] = useState<string | null>(null)
  const [containerWidth, setContainerWidth] = useState(0)
  const [focusedKey, setFocusedKey] = useState<string | null>(null)
  const [lensIndex, setLensIndex] = useState(0)
  const [showAdvanced, setShowAdvanced] = useState(false)
  // A mailing address is asked as a block at any width: at a desk, a press on its box opens the block under the page.
  const [deskBlockKey, setDeskBlockKey] = useState<string | null>(null)
  // A form drawn from a paper's words carries them (punch list #452): the same words as text, open on a phone, where
  // the page is too small to read, and one press away at a desk.
  const words = useMemo(() => paperWordsOf(schema), [schema])
  const [wordsOpen, setWordsOpen] = useState<boolean | null>(null)
  // An uploaded page has no words to show as text, and at a phone's width its print is small (punch list #453): one
  // press draws the page at twice the size inside its frame, to pan across, with the box being asked still lit.
  const [large, setLarge] = useState(false)
  const showWords = wordsOpen ?? narrow
  const containerRef = useRef<HTMLDivElement>(null)
  const lensRef = useRef<HTMLDivElement>(null)
  const reviewRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const res = await fetch(templateUrl)
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const bytes = await res.arrayBuffer()
        if (!cancelled) setPdf(bytes)
      } catch (e) {
        if (!cancelled) setPdfError(formatErrorMessage(e))
      }
    })()
    return () => {
      cancelled = true
    }
  }, [templateUrl])

  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const measure = () => setContainerWidth(el.clientWidth)
    measure()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null
    ro?.observe(el)
    window.addEventListener('resize', measure)
    return () => {
      ro?.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [])

  const firstPage = schema.pages[0] ?? { width: 612, height: 792 }
  const fit = fitScale(containerWidth, firstPage.width)
  const scale = narrow && large ? largePageScale(fit) : fit
  const sequence = useMemo(() => lensSequence(schema, showAdvanced), [schema, showAdvanced])
  const progress = useMemo(() => fillProgress(schema, values), [schema, values])
  const current: FormBox | null = sequence[Math.min(lensIndex, Math.max(0, sequence.length - 1))] ?? null
  const review = useMemo(() => reviewRows(schema, values, lang), [schema, values, lang])
  const stillNeeded = review.filter((r) => r.missing).length
  const deskBlock = !narrow && deskBlockKey ? schema.boxes.find((b) => b.key === deskBlockKey) ?? null : null
  const lensBox = narrow ? current : deskBlock
  const t = (k: string, vars?: Record<string, string | number>) => fillString(lang, k, vars)

  const setText = useCallback(
    (box: FormBox, raw: string) => {
      if (box.oneOf) onValuesChange(setOneOfValue(schema, values, box.key, raw))
      else {
        const next = { ...values }
        if (raw === '') delete next[box.key]
        else next[box.key] = raw
        onValuesChange(next)
      }
    },
    [schema, values, onValuesChange],
  )
  const toggle = useCallback((key: string) => onValuesChange(toggleCheckbox(schema, values, key)), [schema, values, onValuesChange])

  function focusBox(key: string | null) {
    setFocusedKey(key)
    if (key) {
      const i = sequence.findIndex((b) => b.key === key)
      if (i >= 0) setLensIndex(i)
      const box = schema.boxes.find((b) => b.key === key)
      setDeskBlockKey(box && detailOf(box) === 'address' ? key : null)
    }
  }

  function scrollBoxIntoView(key: string) {
    const el = containerRef.current?.querySelector<HTMLElement>(`[data-fill-key="${key}"]`)
    el?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }

  /** A press on Change: open the line again, whatever the width, and bring it into view. */
  function changeAnswer(key: string) {
    const box = schema.boxes.find((b) => b.key === key)
    if (box?.advanced && !showAdvanced) setShowAdvanced(true)
    const i = lensSequence(schema, showAdvanced || Boolean(box?.advanced)).findIndex((b) => b.key === key)
    if (i >= 0) setLensIndex(i)
    setFocusedKey(key)
    const block = box != null && detailOf(box) === 'address'
    setDeskBlockKey(block ? key : null)
    if (narrow || block) {
      // The card opens on the line, and the cursor goes into its box (finding 528): it was left on the press.
      requestAnimationFrame(() => {
        lensRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' })
        lensRef.current?.querySelector<HTMLElement>('input, textarea, select')?.focus({ preventScroll: true })
      })
      return
    }
    const el = containerRef.current?.querySelector<HTMLElement>(`[data-fill-key="${key}"]`)
    el?.scrollIntoView({ block: 'center', behavior: 'smooth' })
    el?.focus({ preventScroll: true })
  }

  function step(dir: -1 | 1) {
    if (dir === 1 && lensIndex >= sequence.length - 1) {
      reviewRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })
      return
    }
    const next = Math.min(sequence.length - 1, Math.max(0, lensIndex + dir))
    setLensIndex(next)
    const b = sequence[next]
    if (b) {
      setFocusedKey(b.key)
      scrollBoxIntoView(b.key)
    }
  }

  // The card that asks one box: under the page on a phone, and beside the box it is for at a desk.
  const lensCard = lensBox ? (
        <div ref={lensRef} data-lens style={{ background: CARD, border: `1px solid ${narrow ? HAIR : INK}`, borderRadius: 10, padding: '0.7rem 0.85rem', boxShadow: narrow ? undefined : '0 8px 24px rgba(0,0,0,.22)' }}>
          <div style={{ fontFamily: 'ui-monospace, Menlo, monospace', fontSize: '0.625rem', letterSpacing: '0.06em', textTransform: 'uppercase', color: COPPER }}>
            {narrow ? `${lensIndex + 1} ${t('of')} ${sequence.length} · ` : ''}
            {isRequiredBox(schema, lensBox) ? t('required') : t('optional')}
          </div>
          <div style={{ fontSize: '0.95rem', fontWeight: 700, color: INK, margin: '0.15rem 0 0.4rem' }}>{boxLabel(lensBox, lang)}</div>
          {isFilled(values[lensBox.key]) && seeded[lensBox.key] === values[lensBox.key] ? (
            <div data-filled-ahead style={{ fontSize: '0.75rem', color: INK, background: BAND, border: `1px solid ${HAIR}`, borderRadius: 6, padding: '0.3rem 0.5rem', marginBottom: '0.4rem' }}>
              {t('filledAhead')}
            </div>
          ) : null}
          <LensInput key={lensBox.key} box={lensBox} schema={schema} values={values} lang={lang} onText={setText} onToggle={toggle} autoFocus={!narrow} />
          {errors[lensBox.key] ? <div style={{ fontSize: '0.75rem', color: PAPER_RED, marginTop: '0.3rem' }}>{errors[lensBox.key]}</div> : null}
          {boxHelp(lensBox, lang) ? <div style={{ fontSize: '0.75rem', color: MUTED, marginTop: '0.35rem', lineHeight: 1.45 }}>{boxHelp(lensBox, lang)}</div> : null}
          {lensBox.sensitive ? <div style={{ fontSize: '0.75rem', color: MUTED, marginTop: '0.25rem', lineHeight: 1.45 }}>{t('sensitiveNote')}</div> : null}
          {narrow ? (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.6rem', gap: '0.5rem' }}>
              <button type="button" onClick={() => step(-1)} disabled={lensIndex === 0} style={{ ...pill, minHeight: 44 }}>
                ‹ {t('back')}
              </button>
              <button type="button" onClick={() => step(1)} style={{ ...pill, minHeight: 44, background: INK, color: CARD, borderColor: INK }}>
                {lensIndex >= sequence.length - 1 ? t('checkAnswers') : !isRequiredBox(schema, lensBox) && !isFilled(values[lensBox.key]) ? t('skip') : t('next')} ›
              </button>
            </div>
          ) : (
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '0.6rem' }}>
              <button type="button" onClick={() => setDeskBlockKey(null)} style={{ ...pill, background: INK, color: CARD, borderColor: INK }}>
                {t('done')}
              </button>
            </div>
          )}
        </div>
  ) : null

  // Only pages that carry a box are shown (the W-9's five instruction pages stay out of the way); page 1 always.
  const allPages = schema.pages.length > 0 ? schema.pages : [firstPage]
  const pages = allPages.map((page, i) => ({ page, pageNo: i + 1 })).filter(({ pageNo }) => pageNo === 1 || schema.boxes.some((b) => b.page === pageNo))

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '0.75rem', flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontSize: '0.6875rem', fontWeight: 700, letterSpacing: '0.14em', textTransform: 'uppercase', color: COPPER }}>{t('fillTitle')}</div>
          <p style={{ margin: '0.15rem 0 0', fontSize: '0.875rem', color: MUTED, lineHeight: 1.45 }}>
            {t('fillIntro')} {narrow ? t('pinch') : ''}
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <span style={{ fontSize: '0.8125rem', color: MUTED, fontVariantNumeric: 'tabular-nums' }}>{t('progress', { done: progress.done, total: progress.total })}</span>
          <button type="button" onClick={() => onLangChange(lang === 'es' ? 'en' : 'es')} style={{ ...pill, minHeight: 44 }}>
            {t('language')}
          </button>
        </div>
      </div>

      {words ? (
        <div data-paper-words style={{ background: CARD, border: `1px solid ${HAIR}`, borderRadius: 10, padding: '0.6rem 0.85rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.6rem', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.8125rem', color: MUTED }}>{t('wordsNote')}</span>
            <button type="button" aria-expanded={showWords} onClick={() => setWordsOpen(!showWords)} style={{ ...pill, minHeight: 44 }}>
              {showWords ? t('hideWords') : t('readWords')}
            </button>
          </div>
          {showWords ? (
            <div style={{ marginTop: '0.5rem', maxHeight: '55vh', overflow: 'auto', color: INK, fontSize: '1rem', lineHeight: 1.6 }}>
              {words.title ? <div style={{ fontWeight: 700, fontSize: '1.05rem', marginBottom: '0.4rem' }}>{words.title}</div> : null}
              {words.paragraphs.map((p, i) => (
                <p key={i} style={{ margin: '0 0 0.6rem' }}>
                  {p}
                </p>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      <div ref={containerRef} data-page-frame={narrow && large ? 'large' : 'fit'} style={{ width: '100%', overflow: 'auto', maxHeight: narrow && large ? '55vh' : undefined, border: `1px solid ${HAIR}`, borderRadius: 8, background: BAND, padding: '0.5rem' }}>
        {pdfError ? (
          <p style={{ margin: 0, padding: '1rem', color: PAPER_RED, fontSize: '0.875rem' }}>Could not load the form: {pdfError}</p>
        ) : !pdf ? (
          <p style={{ margin: 0, padding: '1rem', color: MUTED, fontSize: '0.875rem' }}>Loading the form…</p>
        ) : (
          pages.map(({ page, pageNo }, i) => (
            <div key={pageNo} style={{ position: 'relative', width: page.width * scale, height: page.height * scale, margin: `${i === 0 ? 0 : 10}px auto 0`, boxShadow: '0 1px 4px rgba(0,0,0,.18)', background: CARD }}>
              <PdfPageCanvas bytes={pdf} page={pageNo} scale={scale} />
              {shadedRegions
                .filter((r) => r.page === pageNo)
                .map((r, ri) => {
                  const sr = pdfRectToScreen(r.rect, page, scale)
                  return (
                    <div key={ri} aria-hidden style={{ position: 'absolute', left: sr.left, top: sr.top, width: sr.width, height: sr.height, background: 'repeating-linear-gradient(135deg, rgba(90,107,126,0.14) 0 6px, rgba(90,107,126,0.04) 6px 12px)', border: '1px dashed rgba(90,107,126,0.7)', borderRadius: 3, pointerEvents: 'none' }}>
                      <span style={{ position: 'absolute', left: '50%', top: 6, transform: 'translateX(-50%)', background: INK, color: CARD, fontSize: Math.max(9, 8 * scale), fontWeight: 600, padding: '2px 9px', borderRadius: 999, whiteSpace: 'nowrap', letterSpacing: '0.02em' }}>{t('officeRegion')}</span>
                    </div>
                  )
                })}
              <FormFillOverlay nameSuffix={t('onThePage')} schema={schema} pageNo={pageNo} scale={scale} values={values} lang={lang} focusedKey={focusedKey} errors={errors} todayLabel={todayLabel} signature={signature} onFocus={focusBox} onText={setText} onToggle={toggle} addressOpensBlock />
              {deskBlock && deskBlock.page === pageNo ? <DeskBlock rect={pdfRectToScreen(deskBlock.rect, page, scale)} pageWidth={page.width * scale} pageHeight={page.height * scale}>{lensCard}</DeskBlock> : null}
            </div>
          ))
        )}
      </div>

      {narrow && pdf ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            aria-pressed={large}
            onClick={() => {
              setLarge((v) => !v)
              // Once the page is drawn again at its new size, bring the box being asked back into view.
              if (current) requestAnimationFrame(() => requestAnimationFrame(() => scrollBoxIntoView(current.key)))
            }}
            style={{ ...pill, minHeight: 44 }}
          >
            {large ? t('wholePage') : t('readLarger')}
          </button>
          {large ? <span style={{ fontSize: '0.8125rem', color: MUTED }}>{t('largerNote')}</span> : null}
        </div>
      ) : null}

      {hasAdvancedBoxes(schema) ? (
        <button type="button" onClick={() => setShowAdvanced((v) => !v)} style={{ ...pill, alignSelf: 'flex-start' }}>
          {showAdvanced ? t('hideRarely') : t('showRarely')}
        </button>
      ) : null}

      {narrow ? lensCard : null}

      <div ref={reviewRef} data-review style={{ background: CARD, border: `1px solid ${HAIR}`, borderRadius: 10, padding: '0.7rem 0.85rem' }}>
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap' }}>
          <div style={{ fontSize: '0.95rem', fontWeight: 700, color: INK }}>{t('checkTitle')}</div>
          {stillNeeded > 0 ? (
            <span data-still-needed style={{ fontSize: '0.75rem', fontWeight: 700, color: PAPER_RED }}>
              {t('stillNeeded', { n: stillNeeded })}
            </span>
          ) : null}
        </div>
        <p style={{ margin: '0.15rem 0 0.35rem', fontSize: '0.8125rem', color: MUTED, lineHeight: 1.45 }}>{review.length > 0 ? t('checkIntro') : t('checkEmpty')}</p>
        {review.map((r) => (
          <div key={r.key} data-review-row={r.key} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: '0.1rem 0.6rem', alignItems: 'center', padding: '0.4rem 0', borderTop: `1px solid ${HAIR}` }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '0.75rem', color: MUTED }}>{r.label}</div>
              <div style={{ fontSize: '0.9rem', fontWeight: 600, color: r.missing ? PAPER_RED : INK, overflowWrap: 'anywhere' }}>{r.missing ? t('needed') : r.value}</div>
              {/* Finding 996: at a desk the signer types on the page and no card is drawn, so nothing said a line came
                  filled in. The list they read before signing says it, at every width, until the line is changed. */}
              {!r.missing && typeof values[r.key] === 'string' && seeded[r.key] === values[r.key] ? (
                <div data-review-filled-ahead style={{ fontSize: '0.75rem', color: MUTED, lineHeight: 1.45 }}>
                  {t('filledAhead')}
                </div>
              ) : null}
            </div>
            <button type="button" onClick={() => changeAnswer(r.key)} aria-label={`${t('change')}: ${r.label}`} style={{ ...pill, minHeight: 44 }}>
              {t('change')}
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}

/** Where the desk's block sits: under the box it is for, or over it when the page ends first, and never off the page's side. */
function DeskBlock({ rect, pageWidth, pageHeight, children }: { rect: { left: number; top: number; width: number; height: number }; pageWidth: number; pageHeight: number; children: ReactNode }) {
  const width = Math.min(460, pageWidth - 8)
  const left = Math.max(4, Math.min(rect.left, pageWidth - width - 4))
  const below = rect.top + rect.height + 6
  const over = below + 330 > pageHeight && rect.top > 340
  return (
    <div data-desk-block style={{ position: 'absolute', left, width, zIndex: 6, ...(over ? { bottom: pageHeight - rect.top + 6 } : { top: below }) }}>
      {children}
    </div>
  )
}

function LensInput({ box, schema, values, lang, onText, onToggle, autoFocus = false }: { box: FormBox; schema: FormSchema; values: FormValues; lang: FillLang; onText: (box: FormBox, raw: string) => void; onToggle: (key: string) => void; autoFocus?: boolean }) {
  const [focused, setFocused] = useState(false)
  const inp: CSSProperties = { width: '100%', boxSizing: 'border-box', border: `1px solid ${INK}`, borderRadius: 6, padding: '0.6rem 0.7rem', fontSize: '1rem', fontFamily: box.type === 'digits' ? 'ui-monospace, Menlo, monospace' : 'inherit', letterSpacing: box.type === 'digits' ? '0.12em' : undefined, background: CARD, color: INK }
  if (box.type === 'checkbox') {
    const members = box.group ? schema.boxes.filter((b) => b.type === 'checkbox' && b.group === box.group) : [box]
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
        {members.length > 1 ? <div style={{ fontSize: '0.75rem', color: MUTED }}>{fillString(lang, 'checkOne')}</div> : null}
        {members.map((m) => {
          const on = values[m.key] === true
          return (
            <button key={m.key} type="button" role="checkbox" aria-checked={on} onClick={() => onToggle(m.key)} style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', textAlign: 'left', background: on ? CARD : 'transparent', border: `1px solid ${on ? INK : HAIR}`, boxShadow: on ? `inset 0 0 0 1px ${INK}` : undefined, borderRadius: 8, padding: '0.55rem 0.7rem', fontSize: '0.9rem', color: INK, cursor: 'pointer', fontFamily: 'inherit' }}>
              <span aria-hidden style={{ width: 16, height: 16, borderRadius: 4, border: `2px solid ${on ? INK : MUTED}`, background: on ? INK : 'transparent', color: CARD, fontSize: 11, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                {on ? '✓' : ''}
              </span>
              {boxLabel(m, lang)}
            </button>
          )
        })}
      </div>
    )
  }
  const v = values[box.key]
  if (box.type === 'text' && detailOf(box) === 'address') return <AddressBlock box={box} value={typeof v === 'string' ? v : ''} lang={lang} onText={onText} autoFocus={autoFocus} />
  const hints = detailInputHints(box)
  return (
    <input
      type={hints.type}
      inputMode={box.type === 'digits' ? 'numeric' : hints.inputMode}
      autoComplete={hints.autoComplete}
      autoCapitalize={hints.type === 'email' ? 'off' : undefined}
      aria-label={boxLabel(box, lang)}
      value={displayValue(box, v, focused)}
      onFocus={() => setFocused(true)}
      onBlur={() => {
        setFocused(false)
        if (detailOf(box) === 'phone' && typeof v === 'string' && formatPhone(v) !== v) onText(box, formatPhone(v))
      }}
      onChange={(e) => onText(box, box.type === 'digits' ? acceptDigitsInput(box, e.target.value) : e.target.value)}
      maxLength={box.type === 'text' && box.maxLength ? box.maxLength : undefined}
      style={inp}
    />
  )
}

/**
 * A mailing address as its six lines (punch list #452). The lines are this block's own. What it hands up is the one
 * line the box keeps, written again on every keystroke, so the page and the review read the address as it stands.
 */
function AddressBlock({ box, value, lang, onText, autoFocus }: { box: FormBox; value: string; lang: FillLang; onText: (box: FormBox, raw: string) => void; autoFocus: boolean }) {
  const [parts, setParts] = useState<AddressParts>(() => splitAddress(value))
  const inp: CSSProperties = { width: '100%', boxSizing: 'border-box', border: `1px solid ${INK}`, borderRadius: 6, padding: '0.55rem 0.65rem', fontSize: '1rem', fontFamily: 'inherit', background: CARD, color: INK, minHeight: 44 }
  const cap: CSSProperties = { display: 'grid', gap: '0.15rem', fontSize: '0.6875rem', fontWeight: 700, letterSpacing: '0.04em', textTransform: 'uppercase', color: MUTED, minWidth: 0 }
  const set = (part: keyof AddressParts, raw: string) => {
    const next = { ...parts, [part]: raw }
    setParts(next)
    onText(box, composeAddress(next))
  }
  const line = (part: keyof AddressParts) => {
    const def = ADDRESS_LINES.find((l) => l.part === part)!
    return (
      <label key={part} style={cap}>
        {fillString(lang, part)}
        <input type="text" inputMode={def.inputMode} autoComplete={def.autoComplete} value={parts[part]} onChange={(e) => set(part, e.target.value)} data-address-part={part} autoFocus={autoFocus && part === 'street'} style={inp} />
      </label>
    )
  }
  return (
    <div role="group" aria-label={boxLabel(box, lang)} style={{ display: 'grid', gap: '0.45rem' }}>
      {line('street')}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.45rem' }}>
        {line('suite')}
        {line('country')}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 1fr) minmax(0, 1.3fr)', gap: '0.45rem' }}>
        {line('city')}
        {line('state')}
        {line('zip')}
      </div>
    </div>
  )
}

const pill: CSSProperties = { background: 'transparent', border: `1px solid ${HAIR}`, borderRadius: 999, padding: '0.35rem 0.85rem', fontSize: '0.8125rem', fontWeight: 700, color: INK, cursor: 'pointer', fontFamily: 'inherit' }
