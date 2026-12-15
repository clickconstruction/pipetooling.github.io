import { sizesIn } from '../materials/partMatch'

// Require an inch mark. A bare count, model number or fitting angle is not a diameter.
const INCH = /(?:^|[\s(])(\d+(?:[ -]\d+\/\d+|\/\d+|\.\d+)?)\s*(?:in\b|["”″])/i
const FOOTAGE = /\b(?:ft|feet|lf)\b/i

function singleDiameter(name: string) {
  const token = INCH.exec(name)?.[1]?.replace(' ', '-')
  if (!token || sizesIn(name.replace(/\b(\d+) (\d+\/\d+)/g, '$1-$2')).length !== 1) return null
  const value = sizesIn(token)[0]
  return value && value > 0 ? { token, value } : null
}

// Only compare loose pipe, never a reducer, fitting or assembly component.
export function takeoffPipeSizeHint(fixture: string, part: string): string | null {
  if (!FOOTAGE.test(fixture)) return null
  // Some pipe records are named only by size and material, e.g. 2IN COPPER.
  const plainPipe = /^(?:copper|pex|pvc|cpvc)(?: pipe)?$/i.test(part.replace(INCH, ' ').trim())
  if (!FOOTAGE.test(part) && !plainPipe) return null
  const fitting = /\b(?:reducer|reducing|tee|adapter|elbow|coupling|valve|wye)\b/i
  if (fitting.test(fixture) || fitting.test(part)) return null
  const wanted = singleDiameter(fixture)
  const picked = singleDiameter(part)
  if (!wanted || !picked || wanted.value === picked.value) return null
  return 'Check size · ' + wanted.token + '″ run, ' + picked.token + '″ part'
}

type SearchPart = {
  name: string
  manufacturer?: string | null
  part_types?: { name: string } | null
  notes?: string | null
}

/** Match the requested diameter as a whole, then retain the previous substring
 * matches (including manufacturer, type and notes). Rank before taking 50. */
export function filterPartsByQuery<T extends SearchPart>(parts: T[], query: string, limit = 50): T[] {
  const q = query.trim().toLowerCase()
  if (!q) return parts.slice(0, limit)
  const inch = INCH.exec(q)
  const size = inch && sizesIn(inch[1]!.replace(' ', '-'))[0]
  const rest = inch ? q.replace(INCH, ' ').trim() : ''
  const first: T[] = []
  const other: T[] = []
  for (const part of parts) {
    const name = part.name.toLowerCase()
    if (size && (!rest || name.includes(rest)) && singleDiameter(name)?.value === size) {
      first.push(part)
      if (first.length === limit) break
    } else if (other.length < limit && (name.includes(q) ||
      [part.manufacturer, part.part_types?.name, part.notes].some((f) => f?.toLowerCase().includes(q)))) {
      other.push(part)
      if (!size && other.length === limit) break
    }
  }
  return first.concat(other).slice(0, limit)
}
