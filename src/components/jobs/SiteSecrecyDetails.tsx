/**
 * A site's code name and contact, on the site's panel (punch list #457, step 2). Under the lines that say secrecy is
 * on. Three values, each changed where it sits: the code name, the site contact's name and the contact's phone. A
 * secrecy paper prints them where its words hold their blanks.
 *
 * The office's four roles set them. A reader who cannot sees what is set and no press. Before the migration that
 * keeps them is pushed the read answers nothing, and the block draws nothing: the panel is as it was.
 *
 * The words and the rules are `lib/addresses/siteDetails.ts`. The write is `site_secrecy_set_details`, which takes
 * all three each time, so a change of one keeps the other two.
 */
import { useEffect, useState } from 'react'
import { ChangeableValue, ValueLine, ValueLines, WorkedOutValue } from '../valuesInPlace/ValuesInPlace'
import { SITE_DETAIL_WORDS as W, siteDetailProblem, siteDetailsFromRow, withSiteDetail, type SiteDetailKey, type SiteDetails } from '../../lib/addresses/siteDetails'
import { supabase } from '../../lib/supabase'
import { formatErrorMessage } from '../../utils/errorHandling'

export interface SiteDetailsIo {
  /** The site's three values, or null while the database does not keep them yet. */
  read(siteSecrecyId: string): Promise<SiteDetails | null>
  /** Sets all three, and answers them as kept. */
  save(siteSecrecyId: string, details: SiteDetails): Promise<SiteDetails>
}

/** A column or a function the database does not have yet: the migration is not pushed. */
function notThereYet(error: unknown): boolean {
  const e = (typeof error === 'object' && error !== null ? error : {}) as { code?: string; message?: string }
  return e.code === '42703' || e.code === 'PGRST204' || e.code === 'PGRST202' || /contact_name|contact_phone|site_secrecy_set_details/.test(e.message ?? '')
}

const supabaseSiteDetailsIo: SiteDetailsIo = {
  async read(siteSecrecyId) {
    const { data, error } = await supabase.from('site_secrecy' as never).select('code_name, contact_name, contact_phone').eq('id', siteSecrecyId).maybeSingle()
    if (error) {
      if (notThereYet(error)) return null
      throw error
    }
    return siteDetailsFromRow(data)
  },
  async save(siteSecrecyId, details) {
    const { data, error } = await supabase.rpc('site_secrecy_set_details' as never, { p_site_secrecy_id: siteSecrecyId, p_code_name: details.codeName, p_contact_name: details.contactName, p_contact_phone: details.contactPhone } as never)
    if (error) throw error
    return siteDetailsFromRow(data)
  },
}

const KEYS: readonly SiteDetailKey[] = ['codeName', 'contactName', 'contactPhone']

type Props = {
  siteSecrecyId: string
  /** True for the office's four roles: each value is a press. */
  canSet: boolean
  io?: SiteDetailsIo
}

export function SiteSecrecyDetails({ siteSecrecyId, canSet, io = supabaseSiteDetailsIo }: Props) {
  const [details, setDetails] = useState<SiteDetails | null>(null)
  const [failed, setFailed] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    setDetails(null)
    setFailed(null)
    void io
      .read(siteSecrecyId)
      .then((got) => {
        if (!cancelled) setDetails(got)
      })
      .catch((e: unknown) => {
        if (!cancelled) setFailed(formatErrorMessage(e, W.readFailed))
      })
    return () => {
      cancelled = true
    }
  }, [io, siteSecrecyId])

  if (failed) {
    return (
      <p role="alert" style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-red-700)' }}>
        {failed}
      </p>
    )
  }
  if (!details) return null
  // A reader who sets nothing and has nothing to read gets no block at all.
  if (!canSet && KEYS.every((k) => !details[k])) return null

  const keep = async (key: SiteDetailKey, value: string) => {
    const problem = siteDetailProblem(key, value)
    if (problem) throw new Error(problem)
    try {
      setDetails(await io.save(siteSecrecyId, withSiteDetail(details, key, value)))
    } catch (e) {
      throw new Error(formatErrorMessage(e, W.saveFailed))
    }
  }

  return (
    <div data-site-details style={{ display: 'grid', gap: 4, minWidth: 0 }}>
      <ValueLines>
        {KEYS.map((key) => (
          <ValueLine key={key} label={W.labels[key]}>
            {canSet ? (
              <ChangeableValue text={details[key] || W.unset[key]} label={W.fields[key]} type="text" value={details[key]} canClear hint={W.hint} onKeep={(value) => keep(key, value)} />
            ) : (
              <WorkedOutValue>{details[key] || W.none}</WorkedOutValue>
            )}
          </ValueLine>
        ))}
      </ValueLines>
    </div>
  )
}
