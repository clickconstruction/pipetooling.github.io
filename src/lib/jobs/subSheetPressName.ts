/**
 * A sheet row's press on Jobs → Subs, named with its row (finding 593). The **More** press drew three dots and was
 * named *More* alone, so eleven rows read *More* eleven times with nothing to tell them apart. The name begins with
 * the words of the press (finding 345's rule), then says whose sheet and which job: *More for Dana Whitfield, job
 * 1139 Kingsbury Clinic*. A sheet with no job number is told by its address, and one with neither by its sub alone.
 * Pure.
 */
export interface SubSheetToName {
  /** The sub or the crew the sheet is for. */
  sub: string | null | undefined
  jobNumber: string | null | undefined
  /** The job's name, when the sheet is tied to a job on the Pipeline. */
  jobName: string | null | undefined
  address: string | null | undefined
}

const said = (s: string | null | undefined): string => (s ?? '').trim()

export function subSheetPressName(press: string, sheet: SubSheetToName): string {
  const number = said(sheet.jobNumber)
  const job = number ? `job ${[number, said(sheet.jobName)].filter(Boolean).join(' ')}` : said(sheet.jobName) || said(sheet.address)
  const parts = [said(sheet.sub), job].filter(Boolean)
  return parts.length > 0 ? `${press} for ${parts.join(', ')}` : `${press} for this sheet`
}
