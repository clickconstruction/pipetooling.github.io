/**
 * The folds of the Lien desk's To do list, and the paper a head names (punch list #362, step 4; kept through #460).
 *
 * - **Papers that share one act fold into one row** with a total and one press, where the desk has a press that takes
 *   them all today (`LienBinFoldRule`, handed over by the desk): the affidavits ready to file, the affidavits to send
 *   for approval, the filed liens that owe their copies. A GC's approved notices and the printed notices already fold
 *   (`run:` rows). Twelve rows with the same *File the affidavit* press read as one, with the twelve jobs behind a fold.
 * - **A head says the paper its rows are of** (`lienGroupPaper`), when they are all of one.
 *
 * The list by bin itself (`groupLienNextUpByBin`, v2.7456: one group a bin in the Board's order, with *Later* under one
 * line) stood here until the list went by what you do (`lienNextUpViews.ts`, v2.9094 on a computer, v2.9120 on a
 * phone). Nothing drew it after that, and it was taken out in punch list #460's clean-up.
 *
 * Pure: rows in, rows out. It writes nothing and reads nothing but the rows and the bin the desk names for each.
 */
import type { LienNextUpAction, LienNextUpKind, LienNextUpRow, LienNextUpTarget } from './lienNextUp'
import { lienRowWhy } from './lienRowWhy'
import type { LienDeskSeverity } from './lienDesk'
import { countedLabel } from '../batchWords'

/** The bin a row's paper stands in, as the Board names it; `order` is the bin's place on the Board, notices first. */
export type LienRowBin = { key: string; label: string; kind: 'notice' | 'affidavit'; order: number }

/** One fold the desk can open with a press that exists today: every row of `action` in `bin` becomes one row. */
export type LienBinFoldRule = {
  bin: string
  action: LienNextUpAction
  /** *12 affidavits approved and ready to file* */
  title: (n: number) => string
  /** The one thing to know, under the title. */
  sub: string
  /** The press's words, as the screen it opens says them; null draws the row with no press of its own. */
  button: string | null
  target: LienNextUpTarget
}

/** A paper's name as a group's head says it (punch list #460, step B): the desk's own words for the three papers. */
export const LIEN_PAPER_HEAD_WORDS: Record<LienNextUpKind, string> = { notice: 'Monthly notices', affidavit: 'Lien affidavits', retainage: 'Retainage', release: 'Releases', suit: 'Liens in place' }

/**
 * The paper a group's rows are all of, for its head (punch list #460, step B; the owner's words of 2026-11-30:
 * *"Window Closed" doesn't well specify if it's for a lien or a notice*). A bin's name is shared by two papers
 * (*To send for Master approval*, *Awaiting Master approval*, *Held*) or names none (*Other lien papers*,
 * *Reminders*), so the head says the paper beside it. Null for a group with no rows or with rows of more than one
 * paper, whose rows each say their own.
 */
export function lienGroupPaper(rows: ReadonlyArray<Pick<LienNextUpRow, 'kind'>>): { kind: LienNextUpKind; words: string } | null {
  const first = rows[0]
  if (!first || rows.some((r) => r.kind !== first.kind)) return null
  return { kind: first.kind, words: LIEN_PAPER_HEAD_WORDS[first.kind] }
}

/** A row that stands for several papers folded by a rule here (never a GC's run row, which is `run:`). */
export function isLienFoldRow(row: Pick<LienNextUpRow, 'key'>): boolean {
  return row.key.startsWith('fold:')
}

/**
 * The folds the desk has a press for today. The affidavits ready to file fold when the batch print would take two or
 * more, under the print's own words (*Print 10 for notarization ›*, the door of v2.7398). The affidavits to send fold
 * when the batch send would take two or more, under its words. Each press opens the Affidavits list at that pile,
 * where the batch press of the same name stands with its options. A viewer who is not the lien office gets none.
 */
export function lienBinFolds(f: { office: boolean; printReady: number; printButton: string; sendReady: number; /** Filed liens that owe their copies, and the press that mails them together (punch list #366). */ serveOwed?: number; serveButton?: string }): LienBinFoldRule[] {
  if (!f.office) return []
  const rules: LienBinFoldRule[] = []
  if (f.printReady >= 2) rules.push({ bin: 'affidavit:ready', action: 'file_affidavit', title: (n) => `${n} affidavits approved and ready to file`, sub: 'One stack for the notary, then the county clerk.', button: f.printButton, target: { open: 'affidavit_pile', pile: 'ready' } })
  if (f.sendReady >= 2) rules.push({ bin: 'affidavit:to_send', action: 'draft', title: (n) => `${n} affidavits to send for approval`, sub: 'Not yet sent for approval.', button: `${countedLabel('Send', f.sendReady)} for approval ›`, target: { open: 'affidavit_pile', pile: 'to_draft' } })
  if ((f.serveOwed ?? 0) >= 2) rules.push({ bin: 'affidavit:filed', action: 'record_service', title: (n) => `${n} filed liens owe their copies`, sub: 'One stack for the mail, then each mail number.', button: f.serveButton ?? null, target: { open: 'serve_copies' } })
  return rules
}

/**
 * The press that opens a stack's list (finding 1005). A stack lists a line for each paper. Where every paper is on a
 * job of its own the press reads *The 3 jobs*, as it always did. Two liens on one job are two papers and one job, so
 * the press then counts both: *The 2 papers on 1 job*.
 */
export function lienFoldPressWords(jobs: ReadonlyArray<{ jobId: string }>): string {
  const papers = jobs.length
  const distinct = new Set(jobs.map((j) => j.jobId)).size
  if (distinct === papers) return `The ${papers} jobs`
  return `The ${papers} papers on ${distinct === 1 ? '1 job' : `${distinct} jobs`}`
}

const SEVERITY_RANK: Record<LienDeskSeverity, number> = { red: 0, amber: 1, quiet: 2 }

/** Fold every row a rule takes into one, where two or more share it; the folded row stands where the first of them stood. */
function foldRows(rows: ReadonlyArray<LienNextUpRow>, bin: LienRowBin, rules: ReadonlyArray<LienBinFoldRule>): LienNextUpRow[] {
  let out = [...rows]
  for (const rule of rules) {
    if (rule.bin !== bin.key) continue
    const members = out.filter((r) => r.action === rule.action && r.jobId && !r.jobs)
    if (members.length < 2) continue
    const dated = members.filter((m) => m.dueOn).sort((a, b) => (a.dueOn! < b.dueOn! ? -1 : a.dueOn! > b.dueOn! ? 1 : 0))
    const first = dated[0] ?? members[0]!
    const folded: LienNextUpRow = {
      key: `fold:${bin.key}:${rule.action}`,
      kind: first.kind,
      jobId: null,
      gcId: null,
      title: rule.title(members.length),
      sub: rule.sub,
      detail: rule.sub,
      dueOn: first.dueOn,
      daysLeft: first.daysLeft,
      severity: members.map((m) => m.severity).sort((a, b) => SEVERITY_RANK[a] - SEVERITY_RANK[b])[0]!,
      group: first.group,
      action: rule.action,
      // A viewer with no move on the papers has none on the fold either.
      button: members.some((m) => m.button) ? rule.button : null,
      target: rule.target,
      jobs: members.map((m) => ({ jobId: m.jobId!, title: m.title, dueOn: m.dueOn })),
      // The fold's own sentence (`lienRowWhy.ts`): how many, and the first day among them.
      why: lienRowWhy({ paper: first.kind, action: rule.action, canMove: members.some((m) => m.button), dueOn: first.dueOn, count: members.length }),
    }
    const at = out.indexOf(members[0]!)
    const taken = new Set(members)
    out = [...out.slice(0, at).filter((r) => !taken.has(r)), folded, ...out.slice(at).filter((r) => !taken.has(r))]
  }
  return out
}

// The phone's two print buttons use the same rows. The desk also checks the print plan for holds.
export function isPhoneReadyAffidavit(r: LienNextUpRow, binFor: (row: LienNextUpRow) => LienRowBin | null): r is LienNextUpRow & { jobId: string } {
  return r.kind === 'affidavit' && r.action === 'file_affidavit' && !!r.button && !!r.jobId && !r.jobs && binFor(r)?.key === 'affidavit:ready'
}

/**
 * On phone To do only the ready-to-file stack folds. Pass just those rows through the desktop rule so unrelated
 * bins keep their order. Keep the originals for the phone's job screens, paper doors and individual actions.
 */
export function phoneReadyAffidavits(rows: ReadonlyArray<LienNextUpRow>, binFor: (row: LienNextUpRow) => LienRowBin | null, folds: ReadonlyArray<LienBinFoldRule> = []) {
  const rule = folds.find(f => f.bin === 'affidavit:ready' && f.action === 'file_affidavit')
  if (!rule) return null
  const members = rows.filter(r => isPhoneReadyAffidavit(r, binFor))
  if (members.length < 2) return null
  const stack = foldLienRows(members, binFor, [rule]).find(isLienFoldRow)
  if (!stack) return null
  const taken = new Set<LienNextUpRow>(members)
  return { stack, members, rows: rows.flatMap(r => r === members[0] ? [stack] : taken.has(r) ? [] : [r]) }
}

/**
 * The rows with the desk's folds applied (punch list #460, step D), for a list that is not grouped by bin: papers
 * that share one act in one bin are still one row with one press, so twelve affidavits ready to file read as one
 * under *Print and mail*. A row with no bin is passed through. The order is the bins', then the rows with none.
 */
export function foldLienRows(rows: ReadonlyArray<LienNextUpRow>, binFor: (row: LienNextUpRow) => LienRowBin | null, folds: ReadonlyArray<LienBinFoldRule> = []): LienNextUpRow[] {
  const bins = new Map<string, { bin: LienRowBin; rows: LienNextUpRow[] }>()
  const loose: LienNextUpRow[] = []
  for (const r of rows) {
    const bin = binFor(r)
    if (!bin) {
      loose.push(r)
      continue
    }
    const held = bins.get(bin.key)
    if (held) held.rows.push(r)
    else bins.set(bin.key, { bin, rows: [r] })
  }
  return [...[...bins.values()].sort((a, b) => a.bin.order - b.bin.order).flatMap(({ bin, rows: binRows }) => foldRows(binRows, bin, folds)), ...loose]
}
