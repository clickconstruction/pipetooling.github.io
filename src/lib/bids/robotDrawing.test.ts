import { describe, expect, it } from 'vitest'
import { checkedCountLink, drawingLayers, drawingWork } from './robotDrawing'
const line = {
  item: 'Valve',
  unit: 'ea',
  qty: 2,
  page: 1,
  source: 'A1',
  amount: 800,
  plot: '1:100,100 250,300;2:500,500',
}
const pipe = {
  ...line,
  item: 'Water',
  unit: 'ft',
  qty: 50,
  plot: '1:100,110,200,110 200,110,200,300',
}
describe('independent CountTooling drawings', () => {
  it('separates sheets, preserves per-item geometry, and does not derive selling quantities from lengths', () => {
    const layers = drawingLayers({
      scales: '1:10,10,210,10,20',
      items: [line, pipe],
    })
    expect([...layers.keys()]).toEqual([1, 2])
    const layer = layers.get(1)!
    const all = drawingWork('Fable', layer, -1, layer.scale)
    expect(all.points).toEqual([
      [100, 100],
      [250, 300],
    ])
    expect(all.lines).toHaveLength(2)
    expect(layers.get(2)?.scale).toBeNull()
    expect(drawingWork('Astra', layer, 0, null).lines).toEqual([])
    expect(drawingWork('Fable', layer, -2, null).points).toEqual([])
    expect(layer.scale).toEqual([10, 10, 210, 10, 20])
    expect(pipe.qty).toBe(50)
  })
  it('keeps old estimates, invalid traces and modeled allowances out of the overlay', () => {
    const items = [
      { ...line, method: 'modeled' },
      { ...line, method: 'allowance' },
      ...['', '17:1,2', '1:1,9999', '1:1,', '1:a,b', '1:2,-3'].map((plot) => ({
        ...line,
        plot,
      })),
      { ...pipe, plot: '1:0,0,0,0' },
    ]
    expect(drawingLayers({ items }).size).toBe(0)
    for (const scales of ['1:0,0,100,0,0', '1:2,2,2,2,5', '1:0,0,100,0,10;1:1,1,2,2,30']) {
      expect(drawingLayers({ items: [line], scales }).get(1)?.scale).toBeNull()
    }
  })
  it('uses only the existing CountTooling project origin', () => {
    expect(checkedCountLink('https://counttooling.com/app/?t=example')).toBeTruthy()
    for (const bad of ['https://counttooling.com.example.com', 'javascript:alert(0)', 'https://name@counttooling.com/'])
      expect(checkedCountLink(bad)).toBeUndefined()
  })
})
