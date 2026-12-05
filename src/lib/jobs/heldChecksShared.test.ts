import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { HeldCheckFacts } from './heldCheck'

// The shared read is the default reader's alone, so the default reader is the one stubbed here.
const readHeldCheckFacts = vi.fn<(todayYmd: string) => Promise<HeldCheckFacts>>()
vi.mock('./heldCheckIo', () => ({ readHeldCheckFacts: (todayYmd: string) => readHeldCheckFacts(todayYmd) }))

const FACTS = (todayYmd: string): HeldCheckFacts => ({ holds: [], lines: [], bank: [], bankPayer: {}, toHold: [], bills: [], jobLabel: {}, lienedJobIds: [], todayYmd })

describe('one read of the held checks for both doors', () => {
  beforeEach(async () => {
    readHeldCheckFacts.mockReset()
    readHeldCheckFacts.mockImplementation(async (d) => FACTS(d))
    // Forget whatever an earlier case left shared.
    ;(await import('./heldChecksShared')).heldChecksChanged()
  })

  it('answers two doors with one read, and reads again once the short while has passed or the day has turned', async () => {
    const { readHeldCheckFactsShared, HELD_CHECKS_SHARED_MS } = await import('./heldChecksShared')
    const a = readHeldCheckFactsShared('2026-11-24', undefined, 1_000)
    const b = readHeldCheckFactsShared('2026-11-24', undefined, 1_000 + HELD_CHECKS_SHARED_MS - 1)
    expect(b).toBe(a)
    expect(readHeldCheckFacts).toHaveBeenCalledTimes(1)
    await readHeldCheckFactsShared('2026-11-24', undefined, 1_000 + HELD_CHECKS_SHARED_MS)
    expect(readHeldCheckFacts).toHaveBeenCalledTimes(2)
    await readHeldCheckFactsShared('2026-11-25', undefined, 1_000 + HELD_CHECKS_SHARED_MS)
    expect(readHeldCheckFacts).toHaveBeenCalledTimes(3)
  })

  it('forgets the read and tells every door after a press, and stops telling a door that has gone', async () => {
    const { readHeldCheckFactsShared, heldChecksChanged, onHeldChecksChanged } = await import('./heldChecksShared')
    const told = vi.fn()
    const off = onHeldChecksChanged(told)
    await readHeldCheckFactsShared('2026-11-24', undefined, 1_000)
    heldChecksChanged()
    expect(told).toHaveBeenCalledTimes(1)
    await readHeldCheckFactsShared('2026-11-24', undefined, 1_001)
    expect(readHeldCheckFacts).toHaveBeenCalledTimes(2)
    off()
    heldChecksChanged()
    expect(told).toHaveBeenCalledTimes(1)
  })

  it('does not keep a read that failed, and never shares a reader handed in', async () => {
    const { readHeldCheckFactsShared } = await import('./heldChecksShared')
    readHeldCheckFacts.mockRejectedValueOnce(new Error('lost signal'))
    await expect(readHeldCheckFactsShared('2026-11-24', undefined, 1_000)).rejects.toThrow('lost signal')
    await readHeldCheckFactsShared('2026-11-24', undefined, 1_001)
    expect(readHeldCheckFacts).toHaveBeenCalledTimes(2)
    const own = vi.fn(async (d: string) => FACTS(d))
    await readHeldCheckFactsShared('2026-11-24', own, 1_002)
    await readHeldCheckFactsShared('2026-11-24', own, 1_003)
    expect(own).toHaveBeenCalledTimes(2)
    expect(readHeldCheckFacts).toHaveBeenCalledTimes(2)
  })
})
