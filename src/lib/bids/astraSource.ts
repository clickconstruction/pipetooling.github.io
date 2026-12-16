export type SourceTarget = { label: string; key: string; kind: 'room' | 'detail' }
export type EvidenceLine = { name: string; page: number; count?: number; unit?: string; source: string }
export type PageLabel = { text: string; x: number; y: number; width: number; height: number }

// A citation is plain text, never a URL or a page selector. Only the saved numeric page
// chooses the PDF page. Keep the original explanation available in the preview.
export function sourceReferences(source: string) {
  const first = (source.split(/(?:\.\s+|\n|;)/, 1)[0] ?? '').trim().replace(/\.$/, '')
  const heading = first.length <= 64 && /^(?:sheet\s+)?(?:[a-z]{1,5}[-.]?\d|detail\s|plan\s)/i.test(first) ? first : ''
  const targets: SourceTarget[] = []
  const seen = new Set<string>()
  for (const match of source.matchAll(/\b(room|rm\.?|detail)\s+#?([a-z]?\d{1,5}[a-z]?)\b/gi)) {
    if (!match[1] || !match[2]) continue
    const kind = match[1].toLowerCase() === 'detail' ? 'detail' : 'room'
    const key = match[2].toUpperCase()
    const label = (kind === 'detail' ? 'Detail ' : 'Room ') + key
    if (!seen.has(label)) targets.push({ kind, key, label })
    seen.add(label)
  }
  return { heading, targets }
}

// Keep source prose intact, adding navigation only for explicit references.
export function linkedReferences(text: string) {
  return text.split(/(\b(?:room|rm\.?|detail)\s+#?[a-z]?\d{1,5}[a-z]?\b)/gi)
    .map((part, i) => ({ part, target: i % 2 ? sourceReferences(part).targets[0] : undefined }))
}

// Drawing labels commonly omit "Room" or "Detail". Match only a complete, leading
// identifier. A second occurrence, rotated text or no OCR is a page-only reference.
export function findSourceLabel(labels: PageLabel[], target: SourceTarget) {
  const matches = labels.filter(({ text }) => {
    const words = text.toUpperCase().trim().split(/\s+/)
    const prefix = target.kind === 'room' ? /^(?:ROOM|RM\.?)$/ : /^DETAIL$/
    const token = prefix.test(words[0] ?? '') ? words[1] : words[0]
    return token === target.key && !/\b(IS|ARE|MUST|SHALL|SEE|CONFIRMS?)\b/.test(words[2] ?? '')
  })
  return matches.length === 1 ? matches[0] : null
}

export async function matchesPlan(bytes: ArrayBuffer, expected?: string | null) {
  if (!expected || !/^[a-f0-9]{64}$/.test(expected)) return false
  const hash = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2, '0')).join('') === expected
}
