import { useState } from 'react'
import { rfiLabel } from '../../lib/gc/buildingRfis'
import { pDate } from '../../lib/gc/portalI18n'
import type { PortalChangedRow } from '../../lib/gc/tradePortalPage'
import { MUTED } from '../../lib/portal/portalTheme'
import { Btn, Chip } from './gcUi'
import { usePortalLang } from './gcTradePortalLang'
import { usePortalPress, usePress } from './gcTradePortalPress'
import { PortalBlock } from './GcTradePortalUi'

/**
 * A change reaches the job's people, the trade's side (punch list #494, PR 5c): *Changed since you last opened*. The
 * office pressed **Tell the trades** on a signed change order or an answered RFI, and the company got its email. Here is
 * each one it has not answered, in its language, with one press: **We saw it** (`saw_change`). The press stamps the
 * receipt once, the page reads again, and the line is gone. The office then reads that the company saw it. One block per
 * job, over the look-ahead. With no press provider the lines read and no press is drawn.
 */
export function GcTradePortalChanged({ changed }: { changed: PortalChangedRow[] }) {
  const { lang, t } = usePortalLang()
  const pressing = usePortalPress() !== null
  const { busy, problem, run } = usePress()
  const [thanked, setThanked] = useState(false)
  if (changed.length === 0 && !thanked) return null
  const saw = async (receiptId: string) => {
    if (await run('saw_change', { receiptId })) setThanked(true)
  }
  return (
    <div data-portal-anchor="changed" style={{ scrollMarginTop: '0.5rem' }}>
      <PortalBlock title={t('changedTitle')}>
        <div style={{ display: 'grid', gap: '0.7rem' }}>
          {thanked && changed.length === 0 && <div style={{ fontSize: '0.875rem' }}>{t('changedThanks')}</div>}
          {changed.map((c) => (
            <div key={c.receiptId} data-portal-changed={c.receiptId} style={{ display: 'grid', gap: '0.45rem', fontSize: '0.875rem' }}>
              <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'baseline', flexWrap: 'wrap' }}>
                <Chip tone="grey">{pDate(lang, c.toldOn)}</Chip>
                <strong>{c.kind === 'change_order_signed' ? t('paperChange', { n: c.number }) : rfiLabel(c)}</strong>
              </div>
              {c.kind === 'change_order_signed' ? (
                c.text !== '' && <div>{c.text}</div>
              ) : (
                <>
                  {c.text !== '' && <div>{t('mAnswerQ', { text: c.text })}</div>}
                  <div>{t('mAnswerA', { text: c.answer })}</div>
                </>
              )}
              {pressing && (
                <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                  <Btn kind="primary" wrap disabled={busy} onClick={() => void saw(c.receiptId)}>
                    {t('changedSaw')}
                  </Btn>
                </div>
              )}
            </div>
          ))}
          {problem && <div style={{ color: MUTED, fontSize: '0.85rem' }}>{problem}</div>}
        </div>
      </PortalBlock>
    </div>
  )
}
