/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * File the sent copy of a paper a person started off a signing code (call S7-1): the reads and the writes, with the
 * admin client handed in so it runs under vitest. What is kept is `signingCodeSentCopy.ts`, pure.
 *
 * Called by `signing-code-open` alone, after the open has answered a signing link and before the function replies.
 * It reads the paper by the link it was just handed, so it needs nothing new from the open itself
 * (`signingCodeOpen.ts` is not edited: `signing-code` and the signing's two functions bundle that file too, and a
 * change to it would owe their deploys).
 *
 * **One copy a paper.** The copy's id is made from the paper's id, so the same paper always asks for the same row.
 * A copy that is there already is read first and nothing more is done: a person who opens the code again on the same
 * device is handed their paper back and no second copy. Two presses at once both write the same page to the same
 * path, and the table's own key keeps one row (`ignoreDuplicates`). A paper whose copy was never kept, one started
 * before this shipped or one whose write failed, gets it the next time its person opens the code, dated the day the
 * paper went out.
 *
 * **Best effort.** `fileSigningCodeCopyBestEffort` never throws and never waits long: the paper is made and its link
 * is answered whatever happens here. A failure is logged, as the open logs its own.
 */
import { blankValuesNow, paperBlanksFrom } from './paperBlankValues.ts'
import { blanksIn } from './plainPaperBlanks.ts'
import {
  CODE_PAPER_COPY_COLUMNS,
  SIGNING_CODE_COPY_BUCKET,
  acceptUrlToken,
  signingCodeCopyHtml,
  signingCodeCopyIdFrom,
  signingCodeCopyPath,
  signingCodeCopyRow,
  signingCodeCopySeed,
  type CodePaperForCopy,
} from './signingCodeSentCopy.ts'

// The function's own admin client, as far as this file drives it. Loose on purpose, as the other shared files take it.
// deno-lint-ignore no-explicit-any
type Admin = { from(table: string): any; storage: { from(bucket: string): any } }

export interface CodeCopyDeps {
  /** SHA-256 of a string's UTF-8 bytes, in hex: the token's hash, the copy's id and the page's hash. */
  sha256Hex: (value: string) => Promise<string>
}

/**
 * What became of the copy: `filed` now, `there` already, or `none` when the link names no paper off a code (the open
 * lost a race for the paper's link, and the press that won files it).
 */
export type CodeCopyOutcome = 'filed' | 'there' | 'none'

/** The open waits this long for its copy at the most. */
export const CODE_COPY_WAIT_MS = 4000

/** The paper's words as the signer's page shows them: its blanks filled. The row's own words when that cannot be read. */
async function shownWords(admin: Admin, paper: CodePaperForCopy & Record<string, unknown>): Promise<string | null> {
  const body = typeof paper.signing_body_html === 'string' ? paper.signing_body_html : null
  const held = blanksIn(body)
  if (held.length === 0) return body
  try {
    return paperBlanksFrom(paper, await blankValuesNow(admin, paper, held)).body
  } catch (e) {
    console.warn('signing code sent copy blanks skipped', paper.id, e)
    return body
  }
}

/** File the copy of the paper one signing link opens. Throws when a read or the row's write is refused. */
export async function fileSigningCodeCopy(admin: Admin, deps: CodeCopyDeps, acceptUrl: unknown): Promise<CodeCopyOutcome> {
  const token = acceptUrlToken(acceptUrl)
  if (!token) return 'none'
  const { data: paperRow, error: paperErr } = await admin.from('person_contract_documents').select(CODE_PAPER_COPY_COLUMNS).eq('public_token_hash', await deps.sha256Hex(token)).maybeSingle()
  if (paperErr) throw paperErr
  const paper = paperRow as (CodePaperForCopy & Record<string, unknown>) | null
  if (!paper?.id || !paper.signing_code_id) return 'none'
  const copyId = signingCodeCopyIdFrom(await deps.sha256Hex(signingCodeCopySeed(paper.id)))
  if (!copyId) return 'none'

  const [there, code] = await Promise.all([
    admin.from('sent_documents').select('id').eq('id', copyId).maybeSingle(),
    admin.from('signing_codes').select('shown_by').eq('id', paper.signing_code_id).maybeSingle(),
  ])
  if (there.error) throw there.error
  if (there.data) return 'there'
  if (code.error) throw code.error
  const shownBy = (code.data as { shown_by?: string | null } | null)?.shown_by ?? null

  const page = signingCodeCopyHtml(paper, await shownWords(admin, paper))
  const bytes = new TextEncoder().encode(page)
  const path = signingCodeCopyPath(copyId)
  // Written over on purpose: only a press that found no row gets here, and two at once write the same page.
  const kept = await admin.storage
    .from(SIGNING_CODE_COPY_BUCKET)
    .upload(path, bytes, { contentType: 'text/html', upsert: true })
    .then((r: { error: unknown }) => !r.error)
    .catch(() => false)

  const row = signingCodeCopyRow(copyId, paper, shownBy, kept ? { path, hash: await deps.sha256Hex(page), bytes: bytes.length } : null)
  if (!row) return 'none'
  const { error: rowErr } = await admin.from('sent_documents').upsert(row, { onConflict: 'id', ignoreDuplicates: true })
  if (rowErr) throw rowErr
  return 'filed'
}

/**
 * File the copy for an open's answer, when it answered a signing link. Never throws, and gives up waiting after
 * `waitMs`: the answer goes to the signer either way.
 */
export async function fileSigningCodeCopyBestEffort(admin: Admin, deps: CodeCopyDeps, answer: { status: number; body: Record<string, unknown> }, waitMs: number = CODE_COPY_WAIT_MS): Promise<CodeCopyOutcome | 'failed' | 'waiting'> {
  if (answer.status !== 200 || answer.body.ok !== true) return 'none'
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const filing: Promise<CodeCopyOutcome | 'failed'> = fileSigningCodeCopy(admin, deps, answer.body.accept_url).catch((e) => {
      console.error('signing code sent copy', e)
      return 'failed' as const
    })
    const wait = new Promise<'waiting'>((resolve) => {
      timer = setTimeout(() => resolve('waiting'), waitMs)
    })
    const outcome = await Promise.race([filing, wait])
    if (outcome === 'waiting') console.error('signing code sent copy', 'not filed within the wait')
    return outcome
  } catch (e) {
    console.error('signing code sent copy', e)
    return 'failed'
  } finally {
    if (timer !== undefined) clearTimeout(timer)
  }
}
