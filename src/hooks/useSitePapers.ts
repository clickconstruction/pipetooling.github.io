import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { PARTY_PAPER_SELECT } from '../lib/contracts/partyPapersIo'
import type { PartyPaperRow } from '../lib/contracts/partyPapers'
import type { PlaceAnswer } from '../lib/addresses/lookAlikes'
import { developmentSiteScope, siteKeysToRead, type SiteJob } from '../lib/addresses/sitePapers'
import { recoveryFailureFromError, type OfflineRecoveryLastError } from '../lib/offlineRecoveryState'
import { readAnswers } from './useAddressLookAlikes'

/**
 * The papers of a job's site (punch list #439, piece 3): the read behind the section on a job's Documents tab. The
 * answers kept in Addresses that look alike come first, so two spellings of one place read as one site. Then the
 * papers that name one of the site's keys, and the ones that name the job's development. Each table's own row security
 * answers: the office reads every paper, an estimator an outside company's, and the crew their own.
 */
const SELECT = `${PARTY_PAPER_SELECT}, party_name, person_name`
const MOST = 500

const NO_SUBS: ReadonlySet<string> = new Set()

export type SitePapersRead = { rows: PartyPaperRow[] | null; answers: PlaceAnswer[]; failure: OfflineRecoveryLastError | null; reading: boolean; retry: () => void   /** The roster's subs, whose own papers for the site are outside companies' (punch list #439). */
  subs: ReadonlySet<string>
}

/** The roster's subs, by the name their papers are filed under. A read that fails answers none: the lists then show outside parties alone. */
export async function readSubNames(): Promise<Set<string>> {
  const answer = await supabase.from('people').select('name').eq('kind', 'sub').limit(2000)
  if (answer.error) return new Set()
  return new Set(((answer.data ?? []) as Array<{ name: string | null }>).map((p) => (p.name ?? '').trim()).filter(Boolean))
}

/** One read. Throws with the reason. The answers are a help: without them the job's own spelling still reads. */
export async function readSitePapers(job: SiteJob): Promise<{ rows: PartyPaperRow[]; answers: PlaceAnswer[]; subs: Set<string> }> {
  const answers = await readAnswers().catch(() => [] as PlaceAnswer[])
  const [rows, subs] = await Promise.all([readPapersOfSite(siteKeysToRead(job, answers), job.development_id), readSubNames()])
  return { rows, answers, subs }
}

/** Keys asked in one request. A development's many addresses go a chunk at a time. */
const KEYS_A_READ = 40

/**
 * The papers that name one of the keys, or the development: outside companies', and a roster sub's own (punch list
 * #439). A person's paper names a site only when it is a sub's, and the lists ask `subNames` before they show one.
 * Throws with the reason.
 */
async function readPapersOfSite(keys: ReadonlyArray<string>, developmentId: string | null): Promise<PartyPaperRow[]> {
  const reads = []
  for (let from = 0; from < keys.length; from += KEYS_A_READ) {
    reads.push(supabase.from('person_contract_documents').select(SELECT).in('site_address_key', keys.slice(from, from + KEYS_A_READ)).limit(MOST))
  }
  if (developmentId) reads.push(supabase.from('person_contract_documents').select(SELECT).eq('site_development_id', developmentId).limit(MOST))
  const out: PartyPaperRow[] = []
  for (const answer of await Promise.all(reads)) {
    if (answer.error) throw answer.error
    out.push(...((answer.data ?? []) as unknown as PartyPaperRow[]))
  }
  return out
}

/** A development's papers: the ones that name it, and the ones that name the address of a job or a bid in it. */
export async function readDevelopmentSitePapers(developmentId: string, addresses: ReadonlyArray<string | null | undefined>): Promise<{ rows: PartyPaperRow[]; answers: PlaceAnswer[]; subs: Set<string> }> {
  const answers = await readAnswers().catch(() => [] as PlaceAnswer[])
  const scope = developmentSiteScope(developmentId, addresses, answers)
  const [rows, subs] = await Promise.all([readPapersOfSite([...scope.keys], scope.developmentId), readSubNames()])
  return { rows, answers, subs }
}

/** The read for a job, once `enabled`. A job with no address and no development has no site, and nothing is asked. */
export function useSitePapers(job: SiteJob, enabled: boolean): SitePapersRead {
  const address = job.job_address
  const developmentId = job.development_id
  const [rows, setRows] = useState<PartyPaperRow[] | null>(null)
  const [answers, setAnswers] = useState<PlaceAnswer[]>([])
  const [subs, setSubs] = useState<ReadonlySet<string>>(NO_SUBS)
  const [failure, setFailure] = useState<OfflineRecoveryLastError | null>(null)
  const [reading, setReading] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (!enabled || (!(address ?? '').trim() && !developmentId)) {
      setRows(null)
      return
    }
    let live = true
    setReading(true)
    setFailure(null)
    readSitePapers({ job_address: address, development_id: developmentId }).then(
      (read) => {
        if (!live) return
        setRows(read.rows)
        setAnswers(read.answers)
        setSubs(read.subs ?? NO_SUBS)
        setReading(false)
      },
      (e: unknown) => {
        if (!live) return
        setFailure(recoveryFailureFromError(e, 'Couldn’t read the papers for this site'))
        setReading(false)
      },
    )
    return () => {
      live = false
    }
  }, [enabled, address, developmentId, attempt])
  const retry = useCallback(() => setAttempt((n) => n + 1), [])
  return { rows, answers, subs, failure, reading, retry }
}

/** The read for a development's page, once `enabled`. `addresses` are those of its jobs and bids, as the page holds them. */
export function useDevelopmentSitePapers(developmentId: string | null, addresses: ReadonlyArray<string | null | undefined>, enabled: boolean): SitePapersRead {
  // The addresses as one string, so the read runs again only when they change.
  const asked = addresses.map((a) => (a ?? '').trim()).filter(Boolean).join('\n')
  const [rows, setRows] = useState<PartyPaperRow[] | null>(null)
  const [answers, setAnswers] = useState<PlaceAnswer[]>([])
  const [subs, setSubs] = useState<ReadonlySet<string>>(NO_SUBS)
  const [failure, setFailure] = useState<OfflineRecoveryLastError | null>(null)
  const [reading, setReading] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (!enabled || !developmentId) {
      setRows(null)
      return
    }
    let live = true
    setReading(true)
    setFailure(null)
    readDevelopmentSitePapers(developmentId, asked ? asked.split('\n') : []).then(
      (read) => {
        if (!live) return
        setRows(read.rows)
        setAnswers(read.answers)
        setSubs(read.subs ?? NO_SUBS)
        setReading(false)
      },
      (e: unknown) => {
        if (!live) return
        setFailure(recoveryFailureFromError(e, 'Couldn’t read the papers for this site'))
        setReading(false)
      },
    )
    return () => {
      live = false
    }
  }, [enabled, developmentId, asked, attempt])
  const retry = useCallback(() => setAttempt((n) => n + 1), [])
  return { rows, answers, subs, failure, reading, retry }
}
