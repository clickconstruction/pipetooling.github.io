import { describe, expect, it } from 'vitest'
import { previewBoxNames, type PreviewBox } from './boxNamePreview'

const box = (id: string, label: string, extra: Partial<PreviewBox> = {}): PreviewBox =>
  ({ id, jobId: 'one', label, kind: 'box', retiredAt: null, createdAt: '2026-11-05', ...extra })

describe('office box naming preview', () => {
  it('holds both active copies of the same name across jobs without treating a suffix as a duplicate', () => {
    const boxes = [
      box('a', 'G24', { said: 'Brass valves' }), box('b', 'G24', { jobId: 'two', said: 'Copper elbows' }),
      box('c', 'G24B'), box('d', 'G24B', { retiredAt: '2026-11-07' }), box('e', 'CABLE REELS'),
    ]
    const rows = previewBoxNames(boxes, [])
    expect(rows).toMatchObject([
      { box: { id: 'a' }, name: null, description: 'Brass valves', reason: expect.stringContaining('another box') },
      { box: { id: 'b' }, name: null, description: 'Copper elbows', reason: expect.stringContaining('another box') },
      { box: { id: 'e' }, name: 'G25', reason: null },
    ])
  })

  it('compares complete live names without regard to case or outer spaces', () => {
    const rows = previewBoxNames([box('a', 'R5B'), box('b', ' r5b ', { jobId: 'two' }), box('c', 'R5')], [])
    expect(rows.map(r => r.box.id)).toEqual(['a', 'b'])
    expect(rows.every(r => !r.name && r.reason?.includes('another box'))).toBe(true)
  })

  it('reserves explicit names before automatic ones and plans all jobs in stable order', () => {
    const boxes = [
      box('a', 'CONCRETE MIX'), box('b', 'CABLE REELS', { jobId: 'two' }),
      box('c', 'G21B'), box('d', 'G22', { retiredAt: '2026-11-07' }),
      box('e', 'G025B GAS VALVES', { jobId: 'two' }), box('u', 'Unsorted', { kind: 'unsorted' }),
    ]
    const expected = ['G26', 'G27', 'G25B']
    expect(previewBoxNames(boxes, ['G24']).map(row => row.name)).toEqual(expected)
    expect(previewBoxNames([...boxes].reverse(), ['G24']).map(row => row.name)).toEqual(expected)
    expect(previewBoxNames(boxes, ['G40C'])[0]?.name).toBe('G41')
  })

  it('keeps the original description and suggests a loose pile for a storage marker', () => {
    const boxes = [box('a', 'R70 NO CONTAINER'), box('b', 'R71 PILE OF FITTINGS'), box('c', 'R72 WASHERS', { said: 'Crew wrote THIS' })]
    const before = JSON.stringify(boxes)
    expect(previewBoxNames(boxes, [])).toMatchObject([
      { name: 'R70', loose: true, description: '' },
      { name: 'R71', loose: true, description: 'Fittings' },
      { name: 'R72', loose: false, description: 'Crew wrote THIS' },
    ])
    expect(JSON.stringify(boxes)).toBe(before)
  })

  it('holds both duplicate claims and explains retired, sticker and live conflicts across jobs', () => {
    const rows = previewBoxNames([
      box('a', 'G7 BLUE'), box('b', 'G007 GREEN', { jobId: 'two' }),
      box('c', 'G8 PIPES'), box('d', 'G9 BOXES'), box('e', 'G10 VALVES'),
      box('f', 'G8B', { jobId: 'two', retiredAt: '2026-11-08' }), box('g', 'G10', { jobId: 'two' }),
      box('h', 'G11 PUMPS'), box('i', 'G11B HOSES'), box('j', 'COPPER'),
    ], ['G9'])
    expect(rows.slice(0, 7).every(r => !r.name && r.reason)).toBe(true)
    expect(rows[0]?.reason).toContain('another old name')
    expect(rows[2]?.reason).toContain('retired')
    expect(rows[3]?.reason).toContain('sticker')
    expect(rows[4]?.reason).toContain('another box')
    expect(rows[7]?.name).toBe('G12')
  })

  it('never fills a gap below a retired or suffixed name, or picks letters without evidence', () => {
    const old = box('a', 'COPPER')
    expect(previewBoxNames([old], [])[0]?.reason).toMatch(/letters/)
    expect(previewBoxNames([old, box('b', 'R2'), box('c', 'R812B', { retiredAt: '2026-11-09' })], [])[0]?.name).toBe('R813')
    expect(previewBoxNames([old, box('b', 'R999C')], [])[0]?.reason).toContain('999')
    expect(previewBoxNames([box('a', 'ABC'), box('b', 'T8678')], [])).toMatchObject([{ name: 'ABC1' }, { name: null }])
  })
})
