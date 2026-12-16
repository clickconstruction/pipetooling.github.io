/**
 * "Miles you drove for us" on the sub portal (punch list #500): once a week a contractor who gets a pay stub says
 * how many miles they drove for the company, or that they drove none. One box, two presses. The answer prints on
 * that week's pay stub as a record, and is never part of pay. It can be changed until the stub is made.
 */
import { useState } from 'react'
import { CARD, COPPER, HAIR, INK, MUTED, PAPER_GREEN, PAPER_RED } from '../../lib/portal/portalTheme'
import { formatSubPortalDate, type SubPortalLang, type SubPortalStringKey } from '../../lib/subPortal/subPortalI18n'
import { portalFailure, type PortalFailureCause } from '../../lib/portal/portalFailure'
import { PortalFailureNote } from '../portal/PortalFailureNote'
import { parseMilesTyped, mileRefusalKind, type MileRefusalKind, type MilesCard } from '../../lib/pay/mileReports'

type T = (key: SubPortalStringKey, vars?: Record<string, string>) => string

/** One press, as the page sends it: the miles typed, or none. It answers with the card as the function now holds it. */
export type SubPortalMilesAnswer = { action: 'report_miles'; week_start: string; miles: number } | { action: 'no_miles'; week_start: string }
export type SubPortalMilesResult = { ok: true; miles: MilesCard | null } | { ok: false; failure: PortalFailureCause; refusal?: MileRefusalKind | null }

export type SubPortalMilesCardProps = {
  miles: MilesCard
  lang: SubPortalLang
  t: T
  onAnswer: (answer: SubPortalMilesAnswer) => Promise<SubPortalMilesResult>
  /** The office's number, offered beside a refusal. */
  phone?: string | null
}

/** Each refusal, the box's own and the function's, in the page's language. */
const REFUSAL_KEY: Record<MileRefusalKind, SubPortalStringKey> = {
  blank: 'milesRefuseBlank',
  notWhole: 'milesRefuseNotWhole',
  zero: 'milesRefuseZero',
  tooMany: 'milesRefuseTooMany',
  changed: 'milesClosed',
  notAsked: 'milesRefuseNotAsked',
  wrongWeek: 'milesRefuseWrongWeek',
  officeLooking: 'milesOfficeLooking',
}

const press = (primary: boolean, dead: boolean) =>
  ({
    background: primary ? (dead ? '#e7e2d7' : COPPER) : CARD,
    color: primary ? (dead ? MUTED : '#fff') : INK,
    border: `1px solid ${primary && !dead ? COPPER : HAIR}`,
    borderRadius: 7,
    padding: '10px 14px',
    minHeight: 44,
    fontSize: 14,
    fontWeight: 700,
    fontFamily: 'inherit',
    cursor: dead ? 'default' : 'pointer',
  }) as const

export function SubPortalMilesCard({ miles, lang, t, onAnswer, phone = null }: SubPortalMilesCardProps) {
  const [card, setCard] = useState<MilesCard>(miles)
  const [typed, setTyped] = useState('')
  /** The box is open: nobody answered yet, or the contractor pressed Change. */
  const [changing, setChanging] = useState(false)
  const [busy, setBusy] = useState(false)
  const [refusal, setRefusal] = useState<SubPortalStringKey | null>(null)
  const [failure, setFailure] = useState<PortalFailureCause | null>(null)
  const [last, setLast] = useState<SubPortalMilesAnswer | null>(null)

  const parsed = parseMilesTyped(typed)
  const asking = card.open && (card.reported == null || changing)
  const day = (ymd: string) => formatSubPortalDate(ymd, lang)

  const send = async (answer: SubPortalMilesAnswer) => {
    setBusy(true)
    setRefusal(null)
    setFailure(null)
    setLast(answer)
    const res = await onAnswer(answer)
    setBusy(false)
    if (!res.ok) {
      // The week's stub was made while the card was open: the card shuts and says so in its own line.
      if (res.refusal === 'changed') {
        setCard((c) => ({ ...c, open: false }))
        setChanging(false)
      } else if (res.refusal) setRefusal(REFUSAL_KEY[res.refusal])
      else setFailure(res.failure)
      return
    }
    if (res.miles) setCard(res.miles)
    setChanging(false)
    setTyped('')
  }

  const report = () => {
    if (!parsed.ok) {
      setRefusal(REFUSAL_KEY[mileRefusalKind(parsed.reason) ?? 'blank'])
      return
    }
    void send({ action: 'report_miles', week_start: card.weekStart, miles: parsed.miles })
  }

  const kept = card.reported
  const keptLine = !kept ? null : kept.miles === 0 ? t('milesReportedNone', { day: day(kept.day) }) : kept.miles === 1 ? t('milesReportedOne', { day: day(kept.day) }) : t('milesReported', { n: kept.miles.toLocaleString('en-US'), day: day(kept.day) })
  const reportLabel = !parsed.ok ? t('milesReportBare') : parsed.miles === 1 ? t('milesReportOne') : t('milesReport', { n: parsed.miles.toLocaleString('en-US') })

  return (
    <div data-miles-card style={{ background: CARD, border: `1px solid ${HAIR}`, borderRadius: 10, padding: '14px 16px', color: INK }}>
      <div style={{ fontSize: 13, color: MUTED, fontWeight: 700 }}>{t('milesWeek', { from: day(card.weekStart), to: day(card.weekEnd) })}</div>
      {keptLine ? (
        <div data-miles-kept style={{ fontSize: 15, fontWeight: 700, marginTop: 6, color: PAPER_GREEN }}>
          {keptLine}
        </div>
      ) : null}
      {!card.open ? <div style={{ fontSize: 13, color: MUTED, marginTop: 6 }}>{t('milesClosed')}</div> : null}
      {asking ? (
        <>
          <div style={{ fontSize: 13, color: MUTED, marginTop: 6 }}>{t('milesHint')}</div>
          <label style={{ display: 'block', fontSize: 12.5, fontWeight: 700, marginTop: 12 }}>
            {t('milesBox')}
            <input
              data-miles-box
              type="text"
              inputMode="numeric"
              autoComplete="off"
              value={typed}
              disabled={busy}
              onChange={(e) => {
                setTyped(e.target.value)
                setRefusal(null)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') report()
              }}
              style={{ display: 'block', width: '100%', maxWidth: 180, marginTop: 4, padding: '10px 12px', fontSize: 16, fontFamily: 'inherit', border: `1px solid ${HAIR}`, borderRadius: 7, background: CARD, color: INK, boxSizing: 'border-box' }}
            />
          </label>
          {refusal ? (
            <div role="alert" data-miles-refusal style={{ fontSize: 13, color: PAPER_RED, fontWeight: 700, marginTop: 6 }}>
              {t(refusal)}
            </div>
          ) : null}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
            <button type="button" data-miles-report disabled={busy} aria-disabled={!parsed.ok} onClick={report} style={press(true, !parsed.ok || busy)}>
              {reportLabel}
            </button>
            <button type="button" data-miles-none disabled={busy} onClick={() => void send({ action: 'no_miles', week_start: card.weekStart })} style={press(false, busy)}>
              {t('milesNone')}
            </button>
            {kept ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setChanging(false)
                  setTyped('')
                  setRefusal(null)
                  setFailure(null)
                }}
                style={{ ...press(false, busy), border: 'none', background: 'none', color: MUTED }}
              >
                {t('milesCancel')}
              </button>
            ) : null}
          </div>
        </>
      ) : card.open ? (
        <button type="button" data-miles-change onClick={() => setChanging(true)} style={{ ...press(false, false), marginTop: 10 }}>
          {t('milesChange')}
        </button>
      ) : null}
      <PortalFailureNote failure={failure ? portalFailure(failure, 'send', lang, { phone }) : null} lang={lang} onTryAgain={() => (last ? void send(last) : undefined)} busy={busy} />
    </div>
  )
}
