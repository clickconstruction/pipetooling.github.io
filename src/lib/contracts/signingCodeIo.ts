/**
 * The window that shows a signing code: its calls (punch list #458, step 6). A code is made, ended and witnessed by
 * `signing-code`, as the person signed in. The list under the code is read straight from the papers and the code's own
 * row, under each table's row security: the four roles that send a paper read both. Browser io, not pure. The rules
 * are `signingCodeWindow.ts`.
 */
import { supabase } from '../supabase'
import { withSupabaseRetry } from '../../utils/errorHandling'
import { supabaseSiteSecrecyIo } from '../addresses/siteSecrecyIo'
import type { PaperSite } from '../addresses/paperSite'
import { paperSecrecySite } from '../addresses/siteSecrecy'
import type { BookPaperRow } from '../jobs/jobPapers'
import { supabaseJobPapersIo } from '../jobs/jobPapersIo'
import { blankHoldForRow } from './personPaperSendIo'
import { supabaseTextsSwitchIo } from '../quo/textsSwitchIo'
import { CODE_PAPER_COLUMNS, codeSiteColumns, shownCodeOf, type CodePaperRow, type CodeTell, type ShownCode } from './signingCodeWindow'

const FUNCTION_URL = `${import.meta.env.VITE_SUPABASE_URL as string}/functions/v1/signing-code`

async function signedInHeaders(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession()
  const jwt = data.session?.access_token
  if (!jwt) throw new Error('Not signed in.')
  return { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt}`, apikey: import.meta.env.VITE_SUPABASE_ANON_KEY as string }
}

/**
 * Who made each code this tab is showing, and the newest access token of theirs the tab has seen (finding 798,
 * v2.9171). A window ends its code when it goes away. **View as** changes who the tab is, in every tab at once, so
 * the window went away and sent its end as the account being viewed. The function leaves another person's window
 * code alone, and the code stood for the rest of its hour with nothing to end it. The end is signed by the code's
 * maker: their session is still good under a View as, which only sets it aside.
 *
 * Kept in memory only, for the life of the tab, and never past the code's end.
 */
const makers = new Map<string, { userId: string; jwt: string }>()
let listening = false

/** Keep a maker's token fresh while the tab is still theirs. One listener for the tab's life. */
function listenForMakerTokens(): void {
  if (listening) return
  listening = true
  try {
    supabase.auth.onAuthStateChange((_event, session) => {
      const userId = session?.user?.id
      const jwt = session?.access_token
      if (!userId || !jwt) return
      for (const kept of makers.values()) if (kept.userId === userId) kept.jwt = jwt
    })
  } catch {
    // No listener: the token kept when the code was made is used, and it lasts as long as a window's code does.
  }
}

/** Remember who is signed in as the maker of a code just made. Never throws. */
async function keepMaker(codeId: string): Promise<void> {
  try {
    const { data } = await supabase.auth.getSession()
    const userId = data.session?.user?.id
    const jwt = data.session?.access_token
    if (!codeId || !userId || !jwt) return
    makers.set(codeId, { userId, jwt })
    listenForMakerTokens()
  } catch {
    // The end is then sent as whoever is signed in, as it was before.
  }
}

/** One post to `signing-code` as the person signed in, or as `asJwt`. Throws with the function's own reason. */
export async function call(body: Record<string, unknown>, keepalive = false, asJwt?: string): Promise<Record<string, unknown>> {
  const headers = await signedInHeaders().catch((e) => {
    if (!asJwt) throw e
    return { 'Content-Type': 'application/json', Authorization: '', apikey: import.meta.env.VITE_SUPABASE_ANON_KEY as string }
  })
  if (asJwt) headers.Authorization = `Bearer ${asJwt}`
  const res = await fetch(FUNCTION_URL, { method: 'POST', headers, body: JSON.stringify(body), ...(keepalive ? { keepalive: true } : {}) })
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>
  if (!res.ok) throw new Error(typeof json.error === 'string' && json.error.trim() ? json.error : 'That did not go through.')
  return json
}

/**
 * Make a code for one library paper and one site. Throws with the reason: the send's own words for a blank that has
 * no value for this site, else the function's.
 *
 * A paper with blanks is checked first, as a send checks a row, with the paper's words and the code's site and nobody
 * signing yet. The signer's own blanks are left out: the code's page asks for those. So no code is made for a paper
 * nobody could sign, and the reason names each blank and where it is set.
 */
export async function makeSigningCode(input: MakeCodeInput): Promise<ShownCode> {
  const code = shownCodeOf(await makeSigningCodeAnswer(input))
  if (!code) throw new Error('The app could not make the code.')
  await keepMaker(code.codeId)
  return code
}

/** What a code is made from. `life` is a printed code's kind, end and limit (`printCode.ts`): left out, a window's code. */
export type MakeCodeInput = { bookDocumentId: string; site: PaperSite | null; body?: string | null; format?: string | null; life?: { kind: 'print'; ends_at: string; paper_cap: number } }

/**
 * The same make, answering what the function said: a printed code reads its limit and its kind from it. The blank
 * check stands before it, as for a window's code.
 */
export async function makeSigningCodeAnswer(input: MakeCodeInput): Promise<Record<string, unknown>> {
  const site = codeSiteColumns(input.site)
  if ((input.body ?? '').trim()) {
    const hold = await blankHoldForRow(
      {
        signing_body_html: input.body ?? null,
        signing_body_format: input.format ?? null,
        person_name: null,
        party_name: null,
        signer_name: null,
        signer_title: null,
        job_required_paper_id: null,
        site_address_key: site.site_address_key,
        site_development_id: site.site_development_id,
        site_address: site.site_address,
        site_prints_address: false,
      },
      ['signer'],
    )
    if (hold) throw new Error(hold)
  }
  return call({
    action: 'make',
    book_document_id: input.bookDocumentId,
    site_development_id: site.site_development_id,
    site_address_key: site.site_address_key,
    site_address: site.site_address,
    public_origin: typeof window !== 'undefined' ? window.location.origin : undefined,
    ...(input.life ?? {}),
  })
}

/**
 * End a code. `leaving` sends it so it outlives the page, for a window that closes with its tab. Never throws: a
 * code that could not be ended still ends within its hour.
 *
 * A code this tab made is ended as its maker, whoever the tab is signed in as by now (finding 798): see `makers`.
 */
export async function endSigningCode(codeId: string, leaving = false): Promise<void> {
  const maker = makers.get(codeId)
  try {
    try {
      await call({ action: 'end', code_id: codeId }, leaving, maker?.jwt)
    } catch (e) {
      // The maker's token did not take (it ran out, say): once more as whoever is signed in, as before.
      if (!maker) throw e
      await call({ action: 'end', code_id: codeId }, leaving)
    }
    makers.delete(codeId)
  } catch (e) {
    console.warn('signing code not ended', e)
  }
}

/**
 * Keep the person signed in as the witness of every signed paper off their code, or of the named papers alone
 * (finding 734). Answers how many it wrote. A function older than the named papers marks every one: the press on one
 * line is drawn only once that function is deployed.
 */
export async function witnessSigningCode(codeId: string, documentIds?: ReadonlyArray<string>): Promise<number> {
  const json = await call({ action: 'witness', code_id: codeId, ...(documentIds && documentIds.length > 0 ? { document_ids: [...documentIds] } : {}) })
  return typeof json.witnessed === 'number' ? json.witnessed : 0
}

/**
 * Keep how the person signed in is told of a signature, on a code they showed (step 7). It holds for every signature
 * after it. Throws with the function's reason. A code made later opens on this pick with nothing more sent.
 */
export async function tellSigningCode(codeId: string, tell: CodeTell): Promise<void> {
  await call({ action: 'tell', code_id: codeId, tell: { push: tell.push, email: tell.email } })
}

/** Whether the company's texts are on, for the reason beside the text pick. A read that fails says off. */
export async function readTextsOn(): Promise<boolean> {
  try {
    return await supabaseTextsSwitchIo().load()
  } catch {
    return false
  }
}

/** The code's own row as the window reads it: whether it still works, and how many papers it has made. */
export type CodeRowRead = { ends_at: string; ended_at: string | null; papers_made: number }

/**
 * Read a code's row and its papers, once, with no retry of its own: the window reads again a few seconds later.
 * `code` is null when the row could not be read by this person, which the window treats as still working.
 */
export async function readSigningCode(codeId: string): Promise<{ code: CodeRowRead | null; papers: CodePaperRow[] }> {
  const [code, papers] = await Promise.all([
    withSupabaseRetry<CodeRowRead | null>(async () => supabase.from('signing_codes' as never).select('ends_at, ended_at, papers_made').eq('id', codeId).maybeSingle(), 'read the signing code', { maxRetries: 0 }),
    // The code's column is younger than the generated types, so the table is read untyped and the rows are named here.
    withSupabaseRetry<unknown>(async () => supabase.from('person_contract_documents' as never).select(CODE_PAPER_COLUMNS).eq('signing_code_id', codeId).limit(60), 'read who scanned the code', { maxRetries: 0 }),
  ])
  return { code: code ?? null, papers: ((papers ?? []) as CodePaperRow[]).filter((p) => typeof p?.id === 'string') }
}

/** What the window reads before it makes a code: the library, the paper the site asks and the one shown last. */
export type CodePaperFacts = { book: BookPaperRow[]; siteAsksId: string | null; lastShownId: string | null }

/**
 * Read what a code's paper starts from. The library must read. The site's own paper and the paper shown last only
 * pick the start, so a read of either that fails leaves it unpicked.
 */
export async function readCodePaperFacts(site: PaperSite | null, userId: string | null | undefined): Promise<CodePaperFacts> {
  const secrecySite = paperSecrecySite(site)
  const [book, siteRow, last] = await Promise.all([
    supabaseJobPapersIo.readBook(),
    secrecySite ? supabaseSiteSecrecyIo.readLive(secrecySite).catch(() => null) : Promise.resolve(null),
    userId
      ? withSupabaseRetry<Array<{ book_document_id: string | null }>>(
          async () =>
            supabase
              .from('signing_codes' as never)
              .select('book_document_id')
              .eq('shown_by', userId)
              .order('created_at', { ascending: false })
              .limit(1),
          'read the code you showed last',
          { maxRetries: 0 },
        ).catch(() => [])
      : Promise.resolve([]),
  ])
  const siteAsksId = siteRow && siteRow !== 'not-there' ? (siteRow.book_document_id ?? null) : null
  return { book, siteAsksId, lastShownId: (last ?? [])[0]?.book_document_id ?? null }
}
