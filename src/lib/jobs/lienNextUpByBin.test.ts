import { describe, expect, it } from 'vitest'
import type { LienNextUpRow } from './lienNextUp'
import { isLienOffice } from './lienDesk'
import { phoneReadyAffidavits, isLienFoldRow, lienBinFolds, lienFoldPressWords, type LienBinFoldRule, type LienRowBin, foldLienRows, lienGroupPaper } from './lienNextUpByBin'
import { plainSentence } from '../valuesInPlace'

/** The Board's bins, in its order: the notices' column, then the affidavits'. */
const BINS: Record<string, LienRowBin> = {
  'notice:needs_owner': { key: 'notice:needs_owner', label: 'Needs the owner', kind: 'notice', order: 0 },
  'notice:to_send': { key: 'notice:to_send', label: 'To send for Master approval', kind: 'notice', order: 1 },
  'notice:awaiting': { key: 'notice:awaiting', label: 'Awaiting Master approval', kind: 'notice', order: 2 },
  'notice:in_mail': { key: 'notice:in_mail', label: 'Approved · to mail', kind: 'notice', order: 3 },
  'affidavit:needs_property': { key: 'affidavit:needs_property', label: 'Needs the property facts', kind: 'affidavit', order: 7 },
  'affidavit:to_send': { key: 'affidavit:to_send', label: 'To send for Master approval', kind: 'affidavit', order: 8 },
  'affidavit:ready': { key: 'affidavit:ready', label: 'Ready to file', kind: 'affidavit', order: 10 },
}

type Over = Partial<LienNextUpRow> & { bin?: string | null }
const binOf = new Map<string, string | null>()
function row(key: string, over: Over = {}): LienNextUpRow {
  const [kind, jobId] = key.split(':') as ['notice' | 'affidavit' | 'retainage', string]
  const { bin, ...rest } = over
  if (bin !== undefined) binOf.set(key, bin)
  return { key, kind, jobId, gcId: null, title: `Job ${jobId}`, sub: '', dueOn: '2026-11-16', daysLeft: 1, severity: 'red', group: 'now', action: 'draft', button: 'Open', target: { open: 'affidavits', jobId }, ...rest }
}
const binFor = (r: LienNextUpRow) => {
  const key = binOf.get(r.key)
  return key ? BINS[key]! : null
}

const PRINT: LienBinFoldRule = { bin: 'affidavit:ready', action: 'file_affidavit', title: (n) => `${n} affidavits approved and ready to file`, sub: 'One stack for the notary, then the county clerk.', button: 'Print 3 for notarization ›', target: { open: 'affidavits', jobId: '' } }

describe('foldLienRows — papers that share one act are one row (punch list #362, step 4)', () => {
  it('folds the papers that share one act into one row with their jobs behind it, where the desk gave a press', () => {
    const rows = [
      row('affidavit:5', { bin: 'affidavit:ready', action: 'file_affidavit', button: 'File the affidavit' }),
      row('affidavit:6', { bin: 'affidavit:ready', action: 'file_affidavit', button: 'File the affidavit', dueOn: '2026-11-14', daysLeft: -1 }),
      row('affidavit:7', { bin: 'affidavit:ready', action: 'file_affidavit', button: 'File the affidavit', severity: 'amber' }),
      row('affidavit:8', { bin: 'affidavit:to_send', action: 'draft' }),
    ]
    const out = foldLienRows(rows, binFor, [PRINT])
    // The bins in the Board's order: the paper to send, then the stack ready to file.
    expect(out.map((r) => r.key)).toEqual(['affidavit:8', 'fold:affidavit:ready:file_affidavit'])
    const fold = out[1]!
    expect(isLienFoldRow(fold)).toBe(true)
    expect(fold).toMatchObject({ key: 'fold:affidavit:ready:file_affidavit', kind: 'affidavit', jobId: null, title: '3 affidavits approved and ready to file', sub: 'One stack for the notary, then the county clerk.', button: 'Print 3 for notarization ›', action: 'file_affidavit', dueOn: '2026-11-14', daysLeft: -1, severity: 'red' })
    expect(fold.jobs?.map((j) => j.jobId).sort()).toEqual(['5', '6', '7'])
    // The fold says why it is here in its own sentence (`lienRowWhy.ts`): how many, and the first lien day among them.
    expect(plainSentence(fold.why ?? '')).toBe('3 affidavits are approved and ready to file as one stack. The first lien day among them is Nov 14.')
    // One paper alone in its bin is never folded.
    expect(isLienFoldRow(out[0]!)).toBe(false)
  })

  it('does not fold one paper, a bin with no rule, or a row of another act; a viewer with no press gets a fold with none', () => {
    const one = foldLienRows([row('affidavit:5', { bin: 'affidavit:ready', action: 'file_affidavit' })], binFor, [PRINT])
    expect(one.map((r) => r.key)).toEqual(['affidavit:5'])
    const mixed = foldLienRows([row('affidavit:5', { bin: 'affidavit:ready', action: 'file_affidavit' }), row('affidavit:6', { bin: 'affidavit:ready', action: 'review_hold' }), row('notice:1', { bin: 'notice:to_send' }), row('notice:2', { bin: 'notice:to_send' })], binFor, [PRINT])
    expect(mixed).toHaveLength(4)
    expect(mixed.some(isLienFoldRow)).toBe(false)
    const reader = foldLienRows([row('affidavit:5', { bin: 'affidavit:ready', action: 'file_affidavit', button: null }), row('affidavit:6', { bin: 'affidavit:ready', action: 'file_affidavit', button: null })], binFor, [PRINT])
    expect(reader).toHaveLength(1)
    expect(reader[0]).toMatchObject({ key: 'fold:affidavit:ready:file_affidavit', button: null })
  })

  it('the folded row stands where the first of its papers stood, among the rows of its bin the rule leaves alone', () => {
    const held = row('affidavit:9', { bin: 'affidavit:ready', action: 'review_hold' })
    const ready = (id: string) => row(`affidavit:${id}`, { bin: 'affidavit:ready', action: 'file_affidavit' })
    expect(foldLienRows([ready('5'), held, ready('6')], binFor, [PRINT]).map((r) => r.key)).toEqual(['fold:affidavit:ready:file_affidavit', 'affidavit:9'])
    expect(foldLienRows([held, ready('5'), ready('6')], binFor, [PRINT]).map((r) => r.key)).toEqual(['affidavit:9', 'fold:affidavit:ready:file_affidavit'])
  })
})

describe('lienBinFolds — the folds the desk has a press for', () => {
  it('folds the ready affidavits under the print door’s own words, and the ones to send under the batch send’s, each from two papers up', () => {
    const rules = lienBinFolds({ office: true, printReady: 10, printButton: 'Print 10 for notarization ›', sendReady: 3 })
    expect(rules.map((r) => [r.bin, r.action, r.button, r.target])).toEqual([
      ['affidavit:ready', 'file_affidavit', 'Print 10 for notarization ›', { open: 'affidavit_pile', pile: 'ready' }],
      ['affidavit:to_send', 'draft', 'Send 3 for approval ›', { open: 'affidavit_pile', pile: 'to_draft' }],
    ])
    expect(rules[0]!.title(12)).toBe('12 affidavits approved and ready to file')
    expect(rules[1]!.title(4)).toBe('4 affidavits to send for approval')
  })
  it('folds the filed liens that owe their copies under the press that mails them together (punch list #366)', () => {
    const rules = lienBinFolds({ office: true, printReady: 0, printButton: '', sendReady: 0, serveOwed: 12, serveButton: 'Print 12 liens’ copies ›' })
    expect(rules.map((r) => [r.bin, r.action, r.button, r.target, r.sub])).toEqual([['affidavit:filed', 'record_service', 'Print 12 liens’ copies ›', { open: 'serve_copies' }, 'One stack for the mail, then each mail number.']])
    expect(rules[0]!.title(12)).toBe('12 filed liens owe their copies')
    // One alone keeps its own row and its own Lien window.
    expect(lienBinFolds({ office: true, printReady: 0, printButton: '', sendReady: 0, serveOwed: 1, serveButton: 'x' })).toEqual([])
    expect(lienBinFolds({ office: false, printReady: 0, printButton: '', sendReady: 0, serveOwed: 12, serveButton: 'x' })).toEqual([])
  })
  it('gives none to a viewer who is not the lien office, and none for a press that would take fewer than two', () => {
    expect(lienBinFolds({ office: false, printReady: 10, printButton: 'x', sendReady: 3 })).toEqual([])
    expect(lienBinFolds({ office: true, printReady: 1, printButton: 'x', sendReady: 1 })).toEqual([])
  })
})

describe('the press that opens a stack’s list (finding 1005)', () => {
  it('counts jobs where each paper has its own, and papers on jobs where two share one', () => {
    expect(lienFoldPressWords([{ jobId: 'a' }, { jobId: 'b' }, { jobId: 'c' }])).toBe('The 3 jobs')
    expect(lienFoldPressWords([{ jobId: 'a' }, { jobId: 'a' }])).toBe('The 2 papers on 1 job')
    expect(lienFoldPressWords([{ jobId: 'a' }, { jobId: 'a' }, { jobId: 'b' }])).toBe('The 3 papers on 2 jobs')
  })
})

describe('the paper a group’s head says (punch list #460, step B)', () => {
  it('names the one paper every row is of, in the desk’s own words', () => {
    expect(lienGroupPaper([{ kind: 'notice' }, { kind: 'notice' }])).toEqual({ kind: 'notice', words: 'Monthly notices' })
    expect(lienGroupPaper([{ kind: 'affidavit' }])).toEqual({ kind: 'affidavit', words: 'Lien affidavits' })
    expect(lienGroupPaper([{ kind: 'retainage' }, { kind: 'retainage' }])).toEqual({ kind: 'retainage', words: 'Retainage' })
  })

  it('says none for a group of more than one paper, or of no rows: each row says its own', () => {
    expect(lienGroupPaper([{ kind: 'notice' }, { kind: 'affidavit' }])).toBeNull()
    expect(lienGroupPaper([])).toBeNull()
  })
})

describe('the folds on a list that is not grouped by bin (punch list #460, step D)', () => {
  const r = (key: string, over: Partial<LienNextUpRow> = {}): LienNextUpRow => ({ key, kind: 'affidavit', jobId: key.split(':')[1]!, gcId: null, title: key, sub: '', dueOn: '2026-12-15', daysLeft: 15, severity: 'amber', group: 'coming', action: 'file_affidavit', button: 'File the affidavit', target: { open: 'affidavits', jobId: key.split(':')[1]! }, ...over })
  const READY: LienRowBin = { key: 'affidavit:ready', label: 'Ready to file', kind: 'affidavit', order: 10 }
  const SEND: LienRowBin = { key: 'notice:to_send', label: 'To send for Master approval', kind: 'notice', order: 1 }
  const rule: LienBinFoldRule = { bin: 'affidavit:ready', action: 'file_affidavit', title: (n) => `${n} affidavits approved and ready to file`, sub: 'One stack.', button: 'Print 3 for notarization ›', target: { open: 'affidavit_pile', pile: 'ready' } }

  it('makes one row of the papers a rule takes, and passes every other row through', () => {
    const rows = [r('affidavit:a'), r('notice:n', { kind: 'notice', action: 'draft', button: 'Open the notice' }), r('affidavit:b', { dueOn: '2026-12-10' }), r('affidavit:c'), r('retainage:x', { kind: 'retainage', action: 'record_retainage', button: 'Record the retainage' })]
    const binFor = (row: LienNextUpRow) => (row.kind === 'affidavit' ? READY : row.kind === 'notice' ? SEND : null)
    const out = foldLienRows(rows, binFor, [rule])
    // The bins in the Board's order, then the row with none.
    expect(out.map((x) => x.key)).toEqual(['notice:n', 'fold:affidavit:ready:file_affidavit', 'retainage:x'])
    const fold = out[1]!
    expect([fold.title, fold.button, fold.dueOn, fold.jobs?.map((j) => j.jobId)]).toEqual(['3 affidavits approved and ready to file', 'Print 3 for notarization ›', '2026-12-10', ['a', 'b', 'c']])
    // No rule, or a single paper: the rows as they came.
    expect(foldLienRows(rows, binFor).map((x) => x.key).sort()).toEqual(rows.map((x) => x.key).sort())
    expect(foldLienRows([rows[0]!], binFor, [rule]).map((x) => x.key)).toEqual(['affidavit:a'])
  })
})

describe('phoneReadyAffidavits · #460 step E', () => {
  const a = row('affidavit:aa', { bin: PRINT.bin, action: PRINT.action })
  const b = row('affidavit:bb', { bin: PRINT.bin, action: PRINT.action, dueOn: '2026-11-15', daysLeft: 0 })
  const c = row('affidavit:cc', { bin: PRINT.bin, action: PRINT.action })
  const rules = (office: boolean, printReady = 3) => lienBinFolds({ office, printReady, printButton: 'Print', sendReady: 4, serveOwed: 2 })

  it('keeps the first position and earliest date without grouping approvals, service, blocked or waiting rows', () => {
    const other = [
      row('affidavit:dd', { bin: 'affidavit:to_send' }), row('affidavit:ee', { bin: 'affidavit:to_send' }),
      row('affidavit:ff', { bin: PRINT.bin, action: PRINT.action, button: null }),
      row('affidavit:gg', { bin: 'affidavit:needs_property', action: PRINT.action }),
      row('notice:hh', { bin: 'notice:to_send' }),
      row('affidavit:ii', { bin: PRINT.bin, action: 'record_service' }),
    ]
    const result = phoneReadyAffidavits([other[0]!, a, ...other.slice(1), b, c], binFor, rules(true))!
    expect(result.rows).toEqual([other[0], result.stack, ...other.slice(1)])
    expect(result.stack).toMatchObject({ dueOn: b.dueOn, daysLeft: 0, button: 'Print' })
    expect(result.members).toEqual([a, b, c])
    expect(phoneReadyAffidavits([a, ...other], binFor, rules(true))).toBeNull()
    expect(phoneReadyAffidavits([a, b], binFor, rules(true, 1))).toBeNull()
  })

  it.each(['dev', 'master_technician', 'assistant', 'controller', 'subcontractor', 'helpers', 'estimator', 'primary', 'superintendent'])('uses the existing office gate for %s', role => {
    const result = phoneReadyAffidavits([a, b, c], binFor, rules(isLienOffice(role)))
    expect(Boolean(result)).toBe(['dev', 'master_technician', 'assistant', 'controller'].includes(role))
  })
})
