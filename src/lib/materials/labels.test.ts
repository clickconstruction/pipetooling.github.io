import { describe, expect, it } from 'vitest'
import { boxAddress, boxAddressWords, boxClipboardWords, boxCode, boxCodeWords, boxUrl, copiedLabelWords, dashedCode, labelPlate, labelPrintName, labelPrintNames, labelRows, labelSheetEnds, normalizeBoxCode, paperLabelPlan, shortenedLabelsNote } from './labels'

const ID = '1a2b3c4d-0000-4000-8000-000000009003'

describe('the box code', () => {
  it('is the first eight characters of the id, in capitals', () => {
    expect(boxCode(ID)).toBe('1A2B3C4D')
  })

  it('carries the scheme so a phone opens it, short enough for a 25-module code, in the letters a QR packs tight', () => {
    const url = boxUrl(ID)
    // v2.6862: with no scheme an iPhone's camera searched the web for the words.
    expect(url).toBe('HTTPS://PRTS.CO/B/1A2B3C4D')
    expect(new URL(url.toLowerCase()).pathname).toBe('/b/1a2b3c4d')
    // a version-2 QR at level M holds 38 characters of its letter mode
    expect(url.length).toBeLessThanOrEqual(38)
    expect(url).toMatch(/^[0-9A-Z $%*+\-./:]+$/)
    expect(boxAddress(ID)).toBe('prts.co/b/1A2B3C4D')
  })

  it('reads a code back however it was typed', () => {
    expect(normalizeBoxCode('1a2b3c4d')).toBe('1A2B3C4D')
    expect(normalizeBoxCode('1A2B-3C4D')).toBe('1A2B3C4D')
    expect(normalizeBoxCode('7D75')).toBe('')
  })

  it('prints the code for a person with a dash in the middle, and the dashed address round-trips (v2.6796)', () => {
    expect(boxCodeWords(ID)).toBe('1A2B-3C4D')
    expect(boxAddressWords(ID)).toBe('prts.co/b/1A2B-3C4D')
    expect(dashedCode('1a2b3c4d')).toBe('1A2B-3C4D')
    expect(dashedCode('1A2B-3C4D')).toBe('1A2B-3C4D')
    expect(normalizeBoxCode(boxCodeWords(ID))).toBe(boxCode(ID))
    // the QR keeps the code with no dash; the dashed address with its scheme still fits a 25-module code at level M (38 characters)
    expect(boxUrl(ID)).not.toContain('-')
    expect(boxClipboardWords(ID).length).toBeLessThanOrEqual(38)
  })

  it('Copy the label code puts the dashed address in capitals on the clipboard and says so (v2.6800)', () => {
    expect(boxClipboardWords(ID)).toBe('HTTPS://PRTS.CO/B/1A2B-3C4D')
    expect(boxClipboardWords(ID)).toMatch(/^[0-9A-Z $%*+\-./:]+$/)
    expect(copiedLabelWords(ID)).toBe('Copied HTTPS://PRTS.CO/B/1A2B-3C4D. Paste it into the Brother app as a QR code.')
    expect(normalizeBoxCode(boxClipboardWords(ID).split('/').pop() ?? '')).toBe(boxCode(ID))
  })
})

describe('labelRows', () => {
  const line = (partName: string, onHand: number) => ({ partName, manufacturer: null, onHand })

  it('lists what is on hand, then blank rows up to ten', () => {
    const rows = labelRows([line('3/4" copper 90', 25), line('1/2" ball valve', 4), line('gone', 0)])
    expect(rows).toHaveLength(10)
    expect(rows.slice(0, 2)).toEqual([{ partName: '3/4" copper 90', manufacturer: null, onHand: 25 }, { partName: '1/2" ball valve', manufacturer: null, onHand: 4 }])
    expect(rows.slice(2).every((r) => r === null)).toBe(true)
  })

  it('keeps four blank rows under a full box', () => {
    const rows = labelRows(Array.from({ length: 12 }, (_, i) => line(`part ${i}`, 1)))
    expect(rows).toHaveLength(16)
    expect(rows.filter((r) => r === null)).toHaveLength(4)
  })

  it('is ten blank rows on an empty box', () => {
    expect(labelRows([])).toEqual(Array.from({ length: 10 }, () => null))
  })
})

describe('what a label prints in large type (v2.7195)', () => {
  const b = (id: string, label: string, retiredAt: string | null = null) => ({ id, label, retiredAt })

  it('reads the letters and number a name starts with', () => {
    expect(labelPlate('R74 3/4 PEX')).toBe('R74')
    expect(labelPlate('r70 no container')).toBe('R70')
    expect(labelPlate('R12')).toBe('R12')
    expect(labelPlate('  AB7  toilets')).toBe('AB7')
    expect(labelPlate('T8678')).toBe('T8678')
  })

  it('keeps one letter after the number, since R24 and R24B are two boxes', () => {
    expect(labelPlate('R24B')).toBe('R24B')
    expect(labelPlate('R24B PUMPS')).toBe('R24B')
  })

  it('finds none in a name of words, or one that runs on past the number', () => {
    expect(labelPlate('CONCRETE MIX')).toBeNull()
    expect(labelPlate('PVC COUNT')).toBeNull()
    expect(labelPlate('3/4 PEX')).toBeNull()
    expect(labelPlate('R74PEX')).toBeNull()
    expect(labelPlate('Unsorted')).toBeNull()
  })

  it('prints the letters and number alone, and a name of words whole', () => {
    const names = labelPrintNames([b('1', 'R74 3/4 PEX'), b('2', 'R12'), b('3', 'CONCRETE MIX'), b('4', 'R24B')])
    expect([...names.values()]).toEqual(['R74', 'R12', 'CONCRETE MIX', 'R24B'])
  })

  it('prints both names whole when two live boxes would read the same', () => {
    const names = labelPrintNames([b('1', 'R74 3/4 PEX'), b('2', 'R74'), b('3', 'R76 TOILETS'), b('4', 'R76 SINKS')])
    expect([...names.values()]).toEqual(['R74 3/4 PEX', 'R74', 'R76 TOILETS', 'R76 SINKS'])
  })

  it('does not let a retired box hold a short name', () => {
    const names = labelPrintNames([b('1', 'R74 3/4 PEX'), b('2', 'R74', '2026-11-02T00:00:00Z')])
    expect(names.get('1')).toBe('R74')
  })

  it('falls back to the whole name for a box that is not in the list', () => {
    expect(labelPrintName(new Map(), { id: 'x', label: 'R74 3/4 PEX' })).toBe('R74 3/4 PEX')
  })

  it('says under the pick which labels print shorter, and nothing when none does', () => {
    const all = [b('1', 'R74 3/4 PEX'), b('2', 'R12'), b('3', 'R76 TOILETS'), b('4', 'CONCRETE MIX')]
    const names = labelPrintNames(all)
    expect(shortenedLabelsNote(all, names)).toBe('R74 3/4 PEX prints as R74, and 1 more like it. The large type shows just the letters and number.')
    expect(shortenedLabelsNote([all[0]!], names)).toBe('R74 3/4 PEX prints as R74. The large type shows just the letters and number.')
    expect(shortenedLabelsNote([all[1]!, all[3]!], names)).toBeNull()
  })
})


describe('labelSheetEnds', () => {
  it('keeps the final part with the writing lines instead of printing a blank continuation', () => {
    expect(labelSheetEnds(Array(25).fill(30), 21, 720)).toEqual([20, 25])
    expect(labelSheetEnds(Array(24).fill(30), 20, 720)).toEqual([24])
    expect(labelSheetEnds(Array(10).fill(30), 0, 720)).toEqual([10])
  })

  it('uses the height of wrapped rows and keeps their input order', () => {
    expect(labelSheetEnds([80, 30, 50, 90, 20, 20], 4, 130)).toEqual([2, 3, 6])
    expect(labelSheetEnds(Array(249).fill(30.4), 245, 730)).toEqual([24, 48, 72, 96, 120, 144, 168, 192, 216, 240, 249])
  })

  it('stops for a heading or a single row that cannot fit, including a later row', () => {
    expect(labelSheetEnds([30], 1, 0)).toBeNull()
    expect(labelSheetEnds([30, 100, 30], 2, 99)).toBeNull()
    expect(labelSheetEnds([100, 30], 1, 100)).toEqual([1])
    expect(labelSheetEnds([30, 30], 0, 59)).toBeNull()
    expect(labelSheetEnds([30, 30], 0, 60)).toEqual([2])
  })

  it('keeps every part when the last one leaves room for fewer spare lines', () => {
    expect(labelSheetEnds([120, 648, 30, 30, 30, 30], 2, 760)).toEqual([1, 5])
    expect(labelSheetEnds([538, ...Array(9).fill(30)], 1, 760)).toEqual([8])
  })
})

describe('paperLabelPlan', () => {
  const fits = { id: ID, label: 'G6', heights: [30, 30, 30, 30], filled: 2, available: 120 }
  const tooTall = { ...fits, id: 'baad0001-0000-4000-8000-000000000001', available: -15 }
  const latePart = { ...fits, id: 'baad0002-0000-4000-8000-000000000002', heights: [30, 121, 30, 30] }

  it('keeps every ready container in selection order through holds, with breaks keyed by full ID', () => {
    const sameStencilAndCode = { ...fits, id: ID + '2', available: 90 }
    const plan = paperLabelPlan([tooTall, fits, latePart, sameStencilAndCode])
    expect(plan.ready).toEqual([ID, sameStencilAndCode.id])
    expect([...plan.sheets]).toEqual([[ID, [4]], [sameStencilAndCode.id, [1, 4]]])
    expect(plan.held.map(h => h.id)).toEqual([tooTall.id, latePart.id])
    expect(plan.held[0]?.reason).toMatch(/Selected label 1, G6 .*BAAD-0001.*heading.*Shorten.*location/)
    expect(plan.held[1]?.reason).toMatch(/Selected label 3, G6 .*BAAD-0002.*part 2.*Shorten the part/)
  })

  it('reports every failure, including an empty writing grid, and produces no sheets for an empty pick', () => {
    const empty = { ...fits, filled: 0, available: 119 }
    const plan = paperLabelPlan([empty, tooTall, latePart])
    expect(plan.sheets.size).toBe(0)
    expect(plan.ready).toEqual([])
    expect(plan.held.map(h => h.id)).toEqual([empty.id, tooTall.id, latePart.id])
    expect(plan.held[0]?.reason).toMatch(/1A2B-3C4D.*writing.*Shorten/)
    expect(paperLabelPlan([])).toEqual({ ready: [], sheets: new Map(), held: [] })
  })

  it('can retry only the held picks and admit each corrected label independently', () => {
    const first = paperLabelPlan([fits, tooTall, latePart])
    const held = new Set(first.held.map(h => h.id))
    const retry = paperLabelPlan([fits, { ...tooTall, available: 120 }, latePart].filter(l => held.has(l.id)))
    expect(retry.ready).toEqual([tooTall.id])
    expect(retry.held.map(h => h.id)).toEqual([latePart.id])
    expect(retry.held[0]?.reason).toContain('Selected label 2')
    expect(retry.sheets.has(ID)).toBe(false)
  })
})
