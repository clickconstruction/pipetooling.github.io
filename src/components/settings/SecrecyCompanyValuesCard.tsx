/**
 * Settings → Company → **The company on our secrecy papers** (punch list #457, step 2). Two values, each changed where
 * it sits: the company's legal name, and who a secrecy paper from outside the company goes to first. The base
 * agreement and a vendor's paper print them where their words hold the blanks.
 *
 * The owner and a dev set them. The office's other two roles read what is set and press nothing. The words and the
 * rules are `lib/contracts/companyPaperValues.ts`, and the read and the write are `companyPaperValuesIo.ts`, handed
 * in so a test decides them.
 */
import { useCallback, useEffect, useState, type CSSProperties } from 'react'
import { useTakenDown } from '../../hooks/useTakenDown'
import {
  COMPANY_PAPER_CARD,
  COMPANY_PAPER_TAB,
  COMPANY_PAPER_WORDS as W,
  canSetCompanyPaperValues,
  companyPaperValueLine,
  companyPaperValueProblem,
  type CompanyPaperValueKey,
  type CompanyPaperValues,
} from '../../lib/contracts/companyPaperValues'
import { supabaseCompanyPaperValuesIo, type CompanyPaperValuesIo } from '../../lib/contracts/companyPaperValuesIo'
import { formatErrorMessage } from '../../utils/errorHandling'
import { ChangeableValue, ValueLine, ValueLines, WorkedOutValue } from '../valuesInPlace/ValuesInPlace'
import { SettingsFoldCard } from './SettingsFoldCard'

const KEYS: readonly CompanyPaperValueKey[] = ['legalName', 'outsidePaperGoesTo']
const muted: CSSProperties = { margin: 0, color: 'var(--text-muted)', fontSize: '0.875rem', lineHeight: 1.5 }
const ghost: CSSProperties = { fontFamily: 'inherit', fontSize: '0.8125rem', fontWeight: 600, padding: '6px 12px', minHeight: 44, borderRadius: 6, border: '1px solid var(--border-strong)', background: 'var(--surface)', color: 'var(--text-700)', cursor: 'pointer', whiteSpace: 'nowrap' }

type Loaded = { state: 'loading' } | { state: 'done'; values: CompanyPaperValues } | { state: 'failed'; message: string }

export function SecrecyCompanyValuesCard({ role, io = supabaseCompanyPaperValuesIo }: { role: string | null | undefined; io?: CompanyPaperValuesIo }) {
  const canSet = canSetCompanyPaperValues(role)
  const [loaded, setLoaded] = useState<Loaded>({ state: 'loading' })
  const takenDown = useTakenDown()

  const read = useCallback(() => {
    let live = true
    setLoaded({ state: 'loading' })
    io.read()
      .then((values) => {
        if (live && !takenDown()) setLoaded({ state: 'done', values })
      })
      .catch((e: unknown) => {
        if (live && !takenDown()) setLoaded({ state: 'failed', message: formatErrorMessage(e, W.readFailed) })
      })
    return () => {
      live = false
    }
  }, [io, takenDown])
  useEffect(() => read(), [read])

  const keep = async (key: CompanyPaperValueKey, value: string) => {
    const problem = companyPaperValueProblem(key, value)
    if (problem) throw new Error(problem)
    try {
      const values = await io.save(key, value)
      if (!takenDown()) setLoaded({ state: 'done', values })
    } catch (e) {
      throw new Error(formatErrorMessage(e, W.saveFailed))
    }
  }

  const values = loaded.state === 'done' ? loaded.values : null

  return (
    <SettingsFoldCard card={COMPANY_PAPER_CARD} track={COMPANY_PAPER_TAB} valueLine={values ? companyPaperValueLine(values) : null}>
      <div data-secrecy-company-values style={{ padding: '1rem', display: 'grid', gap: 10 }}>
        <p style={muted}>{W.intro}</p>
        {loaded.state === 'loading' && <p style={muted}>Reading the two values…</p>}
        {loaded.state === 'failed' && (
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <span role="alert" style={{ ...muted, color: 'var(--text-red-700)' }}>
              {loaded.message}
            </span>
            <button type="button" onClick={() => read()} style={ghost}>
              Try again
            </button>
          </div>
        )}
        {values && (
          <ValueLines>
            {KEYS.map((key) => (
              <ValueLine key={key} label={W.labels[key]}>
                {canSet ? (
                  <ChangeableValue text={values[key] || W.unset[key]} label={W.fields[key]} type="text" value={values[key]} canClear hint={W.says[key]} onKeep={(value) => keep(key, value)} />
                ) : (
                  <WorkedOutValue>{values[key] || W.none}</WorkedOutValue>
                )}
              </ValueLine>
            ))}
          </ValueLines>
        )}
        {values && !canSet ? <p style={muted}>{W.readOnly}</p> : null}
      </div>
    </SettingsFoldCard>
  )
}
