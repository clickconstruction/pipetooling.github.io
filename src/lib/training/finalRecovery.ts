import { contentVersionOf, drawFinalCheck, gradeFinalCheck, type Course, type CourseQuestion } from './courseContent'

// Only a handed-in pass is recoverable. Keep the seed and selected indices, never the answer key.
export type FinalScope = { userId: string; course: Course; retakeFrom: string | null; latestId: string | null }
export type PendingFinal = {
  id: string
  scope: string
  previous: string | null
  seed: number
  picks: Record<string, number>
  score: number
  draw: string
}

const key = (s: FinalScope) => `training-final:${s.userId}:${s.course.slug}`
const scope = (s: FinalScope) => JSON.stringify([s.userId, s.course.slug, s.course.contentVersion, s.retakeFrom])
const fingerprint = (draw: CourseQuestion[]) => contentVersionOf(draw.map((q) => JSON.stringify([q.id, q.options.map((o) => o.text)])))

export function pendingFinal(s: FinalScope, seed: number, picks: Record<string, number>, draw: CourseQuestion[], score: number): PendingFinal {
  return { id: crypto.randomUUID(), scope: scope(s), previous: s.latestId, seed, picks, score, draw: fingerprint(draw) }
}

export function keepFinal(s: FinalScope, attempt: PendingFinal): boolean {
  try {
    sessionStorage.setItem(key(s), JSON.stringify(attempt))
    return true
  } catch {
    return false
  }
}

export function restoreFinal(s: FinalScope): PendingFinal | null {
  try {
    const a = JSON.parse(sessionStorage.getItem(key(s)) ?? 'null') as PendingFinal | null
    if (!a || a.scope !== scope(s) || !Number.isSafeInteger(a.seed) || typeof a.id !== 'string' || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(a.id)) return null
    // An intervening pass supersedes this attempt. Its own row means the acknowledgement was lost.
    if (a.previous !== s.latestId && a.id !== s.latestId) return null
    const draw = drawFinalCheck(s.course, a.seed)
    if (a.draw !== fingerprint(draw) || Object.keys(a.picks).length !== draw.length) return null
    if (!draw.every((q) => Number.isInteger(a.picks[q.id]) && q.options[a.picks[q.id]!])) return null
    const grade = gradeFinalCheck(draw, a.picks, s.course.finalPass)
    return grade.passed && grade.right === a.score ? a : null
  } catch {
    return null
  }
}

export function forgetFinal(s: FinalScope, id: string) {
  try {
    // A delayed response must never clear a newer attempt.
    if (JSON.parse(sessionStorage.getItem(key(s)) ?? 'null')?.id === id) sessionStorage.removeItem(key(s))
  } catch {
    // Storage can be unavailable. The server's confirmed pass still counts.
  }
}
