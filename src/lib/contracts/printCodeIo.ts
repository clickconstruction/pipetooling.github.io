/**
 * Printed signing codes: their calls (punch list #458, step 8). A code is made and ended by `signing-code`, as the
 * person signed in, through the window code's own calls (`signingCodeIo.ts`). The list is read straight from
 * `signing_codes`, under the table's own row security: the four roles that send a paper read every code, and nobody
 * else reads any. Browser io, not pure. The rules and the words are `printCode.ts`.
 */
import { supabase } from '../supabase'
import { withSupabaseRetry } from '../../utils/errorHandling'
import { readDevelopmentNames } from '../addresses/developmentNamesIo'
import type { DevelopmentNames, PaperSite } from '../addresses/paperSite'
import { PRINT_CODE_COLUMNS, madePrintCodeOf, printCodeLifeBody, printCodePapers, type MadePrintCode, type PrintCodeRow } from './printCode'
import { call, makeSigningCodeAnswer } from './signingCodeIo'
import { SIGNING_CODE_WORDS } from '../../../supabase/functions/_shared/signingCode'

/** The most codes one read asks for. A company hangs a handful of sheets, so this is never met in practice. */
export const PRINT_CODES_READ_MAX = 200

/** What the list draws from: the codes, and the names their ids stand for. */
export interface PrintCodesRead {
  rows: PrintCodeRow[]
  /** A library paper's name by its id. */
  papers: Map<string, string>
  /** A maker's name by their id. */
  people: Map<string, string>
  developments: DevelopmentNames
}

const ids = (values: ReadonlyArray<string | null | undefined>): string[] => [...new Set(values.filter((v): v is string => typeof v === 'string' && v.length > 0))]

/** A few rows' names by id. A read that fails answers no names: a line then says less, and the list still draws. */
async function namesById(table: 'contract_template_documents' | 'users', column: 'document_name' | 'name', wanted: string[], what: string): Promise<Map<string, string>> {
  const out = new Map<string, string>()
  if (wanted.length === 0) return out
  try {
    const rows = await withSupabaseRetry<unknown>(async () => supabase.from(table).select(`id, ${column}`).in('id', wanted), what, { maxRetries: 0 })
    for (const r of (rows as Array<Record<string, string | null>> | null) ?? []) {
      const name = (r[column] ?? '').trim()
      if (r.id && name) out.set(r.id, name)
    }
  } catch (e) {
    console.warn(`${what} failed`, e)
  }
  return out
}

/**
 * Read every printed code that has not been ended and whose day is not over, with the names its lines say. The codes
 * themselves must read, and a failure throws so the list can say why. The names only word a line: a paper, a maker
 * or a development whose name does not read is drawn without it.
 *
 * `nowMs` is this device's clock. The kernel checks each row again when it draws, so a code whose day ends while the
 * list shows leaves it without a new read.
 */
export async function readPrintCodes(nowMs: number = Date.now()): Promise<PrintCodesRead> {
  const got = await withSupabaseRetry<unknown>(
    async () =>
      supabase
        .from('signing_codes')
        .select(PRINT_CODE_COLUMNS)
        .eq('kind', 'print')
        .is('ended_at', null)
        .gt('ends_at', new Date(nowMs).toISOString())
        .order('ends_at', { ascending: true })
        .limit(PRINT_CODES_READ_MAX),
    'read the printed codes',
  )
  const rows = ((got ?? []) as PrintCodeRow[]).filter((r) => typeof r?.id === 'string')
  const [papers, people, developments] = await Promise.all([
    namesById('contract_template_documents', 'document_name', ids(rows.map((r) => r.book_document_id)), 'read the printed codes’ papers'),
    namesById('users', 'name', ids(rows.map((r) => r.shown_by)), 'read who made the printed codes'),
    readDevelopmentNames(ids(rows.map((r) => r.site_development_id))).catch(() => new Map<string, string>()),
  ])
  return { rows, papers, people, developments }
}

/**
 * Make a printed code for one library paper and one site, to work through `ymd` and make `papers` papers at the most.
 * Throws with the reason: the send's own words for a blank with no value for the site, else the function's. The
 * address in the answer holds the token, which is kept nowhere else, so the sheet is drawn from this answer alone.
 */
export async function makePrintCode(input: { bookDocumentId: string; site: PaperSite | null; body?: string | null; format?: string | null; ymd: string; papers: string | number }): Promise<MadePrintCode> {
  const life = printCodeLifeBody(input)
  if (!life) throw new Error(printCodePapers(input.papers) == null ? SIGNING_CODE_WORDS.printPapers : SIGNING_CODE_WORDS.printEnds)
  const code = madePrintCodeOf(await makeSigningCodeAnswer({ bookDocumentId: input.bookDocumentId, site: input.site, body: input.body, format: input.format, life }))
  if (!code) throw new Error('The app could not make the code.')
  return code
}

/**
 * End a printed code. Throws with the reason when the function refuses or cannot be reached, so the list says so: a
 * sheet on a wall keeps working until its code is ended, and a press that failed in silence would leave it up.
 */
export async function endPrintCode(codeId: string): Promise<void> {
  await call({ action: 'end', code_id: codeId })
}
