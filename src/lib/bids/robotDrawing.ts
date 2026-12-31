// Coordinates are relative to the visible whole sheet. CountTooling alone
// converts rough drawing points into PDF units and calibrated footage.
export type DrawingLine = {
  item: string
  unit: string
  qty: number
  page: number
  source: string
  method?: string
  plot?: string | null
  amount: number | null
}
export type DrawingEstimate = { scales?: string | null; items: DrawingLine[] }
export type DrawingSide = 'Astra' | 'Fable'
export type DrawingWork = {
  side: DrawingSide
  points: number[][]
  lines: number[][]
  scale: number[] | null
}
function chunks(code: string | null | undefined, count: number, dimension = false) {
  const out = new Map<number, number[][]>()
  if (!code || typeof code !== 'string' || code.length > 8192) return out
  for (const part of code.split(';')) {
    const match = /^([1-9]|1[0-6])\s*:\s*([0-9., ]+)$/.exec(part.trim())
    if (!match) continue
    const rows = match[2]!
      .trim()
      .replace(/\s*,\s*/g, ',')
      .split(/ +/)
      .map((v) => v.split(','))
    const page = Number(match[1])
    if (
      rows.some(
        (row) =>
          row.length !== count ||
          row.some((n, i) => !/^\d+(?:\.\d+)?$/.test(n) || Number(n) > (i === 4 ? 5000 : 1000)) ||
          (count >= 4 && Number(row[0]) === Number(row[2]) && Number(row[1]) === Number(row[3])) ||
          (dimension && Number(row[4]) < 0.01),
      )
    )
      continue
    const values = rows.map((row) => row.map(Number))
    out.set(page, [...(out.get(page) ?? []), ...values])
  }
  return out
}
export function drawingLayers(e: DrawingEstimate) {
  const scales = chunks(e.scales, 5, true)
  const layers = new Map<
    number,
    {
      scale: number[] | null
      rows: { line: DrawingLine; index: number; coords: number[][] }[]
    }
  >()
  e.items.forEach((line, index) => {
    if ((line.method && !['measured', 'counted'].includes(line.method)) || !['ft', 'ea'].includes(line.unit)) return
    for (const [page, coords] of chunks(line.plot, line.unit === 'ft' ? 4 : 2)) {
      const scale = scales.get(page)
      const layer = layers.get(page) ?? {
        scale: scale?.length === 1 ? scale[0]! : null,
        rows: [],
      }
      layer.rows.push({ line, index, coords })
      layers.set(page, layer)
    }
  })
  return new Map([...layers].sort(([a], [b]) => a - b))
}
export function drawingWork(
  side: DrawingSide,
  layer: ReturnType<typeof drawingLayers> extends Map<number, infer L> ? L : never,
  filter: number,
  scale: number[] | null,
): DrawingWork {
  const work: DrawingWork = { side, scale, points: [], lines: [] }
  for (const { line, index, coords } of layer.rows) {
    if (filter === -1 || filter === index) (line.unit === 'ft' ? work.lines : work.points).push(...coords)
  }
  return work
}
export function checkedCountLink(link?: string | null) {
  if (!link) return
  try {
    const u = new URL(link)
    if (['https://counttooling.com', 'https://www.counttooling.com'].includes(u.origin) && !u.username && !u.password)
      return u.href
  } catch {
    return
  }
}
