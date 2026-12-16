import type { BidCountRow } from '../../types/bids'
import type { AstraLine } from './astraBid'

export type CountChoice = 'apply' | 'keep' | 'undo' | 'recheck'
type Block = 'legacy' | 'multiple' | 'replaced' | 'scope'
export type CountSlot = {
  row: string | null
  have: number | null
  stamp: string
  block: Block | null
  decision: 'keep' | 'apply' | null
  changed: boolean
}

const reasons: Record<Block, string> = {
  legacy: 'This draft predates worksheet review. Check it manually.',
  multiple: 'More than one line has this name. Check the quantities manually.',
  replaced: 'The original row moved or was removed. Check the worksheet manually.',
  scope: 'Check the unit, source, group and sheet before editing this row manually.',
}

// Never infer a writable target in the browser. Only show a decision when the
// visible worksheet agrees with the server snapshot, including optimistic edits.
export function compareCounts(lines: AstraLine[], slots: CountSlot[], rows: BidCountRow[]) {
  const rank = { difference: 0, match: 1, done: 2 }
  return lines.map((line, index) => {
    const slot: CountSlot = slots[index] ?? {
      row: null, have: null, stamp: '', block: 'legacy', decision: null, changed: false,
    }
    const local = rows.filter(row => row.fixture.trim().toLowerCase() === line.name.trim().toLowerCase())
    const synced = slot.row
      ? local.length === 1 && local[0]?.id === slot.row && local[0].count === slot.have
      : !local.length
    const warning = slot.block ? reasons[slot.block] : !synced ? 'Worksheet changed. Refresh before deciding.' : ''
    const group = warning ? 'difference' : slot.decision ? 'done' : slot.have === line.count ? 'match' : 'difference'
    return { line, slot, index, group, warning, reload: !synced && !slot.block } as const
  }).sort((a, b) => rank[a.group] - rank[b.group])
}
