/**
 * The office's number on a dead link's page (punch list #471, step 4, finding 684). A signing code that has ended and
 * a signing link that no longer works both said *ask for a new one* and gave nobody to ask. Their answers now carry
 * the company's main line as a top-level `phone`, the way the box page's refusals do, and the page draws it as **Call
 * the office**.
 *
 * The number is the company's own, from Settings' company block, and never a person's. An answer that carries it
 * still names no paper, no site and nobody.
 */
import { BOX_PAGE_COMPANY_KEY, boxPageCompanyPhone, boxPageOfficePhone } from './boxPage.ts'
import { PORTAL_COMPANY } from './portalCompany.ts'

// The function's own admin client, as far as this file drives it. Loose on purpose, as the other shared files take it.
// deno-lint-ignore no-explicit-any
type Admin = { from(table: string): any }

/** The number a dead link's page offers: Settings' company block first, then the one every public page falls back on. */
export function officeMainLineOf(settingsValueText: string | null | undefined): string {
  return boxPageOfficePhone([boxPageCompanyPhone(settingsValueText), PORTAL_COMPANY.phone])
}

/** The company's main line, read with the function's own client. A read that fails gives the fallback: it never throws. */
export async function officeMainLine(admin: Admin): Promise<string> {
  let block: string | null = null
  try {
    const { data } = await admin.from('app_settings').select('value_text').eq('key', BOX_PAGE_COMPANY_KEY).maybeSingle()
    const text = (data as { value_text?: unknown } | null)?.value_text
    block = typeof text === 'string' ? text : null
  } catch (e) {
    console.warn('officePhone: the settings did not read', e)
  }
  return officeMainLineOf(block)
}

/** An answer as a function sends it: its status and its body. */
export interface OfficePhoneAnswer {
  status: number
  body: Record<string, unknown>
}

/** True for a signing code's *ended* answer, the one a dead code, a token nobody made and a maker who left all get. */
export function isEndedCodeAnswer(answer: OfficePhoneAnswer): boolean {
  return answer.status === 410 && answer.body.code === 'ended'
}

/**
 * A signing code's answer, with the office's number on it when the code has ended. Any other answer is handed back
 * as it came, and the settings are not read for it.
 */
export async function withOfficePhoneWhenEnded(admin: Admin, answer: OfficePhoneAnswer, read: (admin: Admin) => Promise<string> = officeMainLine): Promise<OfficePhoneAnswer> {
  if (!isEndedCodeAnswer(answer)) return answer
  const phone = (await read(admin)).trim()
  return phone ? { status: answer.status, body: { ...answer.body, phone } } : answer
}
