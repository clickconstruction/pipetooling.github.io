import { BOX_NAME_RULE, BOX_NUMBER_MAX, parseBoxName, readTypedName, sentenceWords, siteLetters } from './boxName'
import type { Container } from './onSite'

export type PreviewBox = Pick<Container, 'id' | 'jobId' | 'label' | 'kind' | 'said' | 'retiredAt' | 'createdAt'>
export type BoxSuggestion = {
  box: PreviewBox
  name: string | null
  description: string
  loose: boolean
  reason: string | null
}

type Claim = 'a retired box' | 'another box' | 'another old name' | 'a reserved sticker'

/** Plan the whole site in a stable order. A proposed number never depends on which job opened the preview. */
export function previewBoxNames(boxes: readonly PreviewBox[], stickers: readonly string[]): BoxSuggestion[] {
  const letters = siteLetters(boxes)
  const top = new Map<string, number>()
  const claims = new Map<string, Claim[]>()
  // Keep the same high-water mark as nextFreeName. G24B also occupies number 24.
  function reserve(label: string, source: Claim) {
    const name = parseBoxName(label)
    if (!name) return
    top.set(name.letters, Math.max(name.number, top.get(name.letters) ?? 0))
    const key = name.letters + name.number
    const owners = claims.get(key) ?? []
    owners.push(source)
    claims.set(key, owners)
  }
  for (const label of stickers) reserve(label, 'a reserved sticker')
  // Existing names match as in nameTakenBy. G24 and G24B share a number but are distinct names.
  const liveNames = new Map<string, number>()
  for (const box of boxes) {
    if (box.kind === 'unsorted' || box.retiredAt) continue
    const key = box.label.trim().toUpperCase()
    if (BOX_NAME_RULE.test(key)) liveNames.set(key, (liveNames.get(key) ?? 0) + 1)
  }
  const candidates = []
  for (const box of boxes) {
    if (box.kind === 'unsorted') continue
    const read = readTypedName(box.label)
    const old = !BOX_NAME_RULE.test(box.label)
    // Reserve explicit legacy names before assigning anything, even when they will be held.
    if (read.kind === 'name') reserve(read.name, box.retiredAt ? 'a retired box' : old ? 'another old name' : 'another box')
    const duplicate = (liveNames.get(box.label.trim().toUpperCase()) ?? 0) > 1
    if ((old || duplicate) && !box.retiredAt) candidates.push({ box, read, duplicate })
  }

  return candidates.sort((a, b) => a.box.id.localeCompare(b.box.id)).map(({ box, read, duplicate }) => {
    const words = read.kind === 'words' || read.kind === 'name' ? read.words : ''
    const loose = /\b(no container|pile)\b/i.test(words)
    const description = box.said?.trim() ? box.said : sentenceWords(words.replace(/\b(no container|(?:loose )?pile(?: of)?)\b/gi, ' '))
    const row = { box, description, loose: loose || box.kind === 'loose' }
    const hold = (reason: string) => ({ ...row, name: null, reason })
    if (read.kind === 'name') {
      if (duplicate) return hold(`${read.name} is also on another box on this site.`)
      const parsed = parseBoxName(read.name)!
      const owners = claims.get(parsed.letters + parsed.number)!
      if (owners.length > 1) {
        const other = owners.find(owner => owner !== 'another old name') ?? 'another old name'
        return hold(`${read.name} shares its number with ${other} on this site.`)
      }
      return { ...row, name: read.name, reason: null }
    }
    if (read.kind === 'big-number') return hold('The number must be between 1 and 999.')
    if (read.kind === 'empty') return hold('Check the name on the box.')
    const prefix = read.kind === 'letters' ? read.letters : letters
    if (!prefix) return hold('Check the letters painted on the boxes. This site has no standard name yet.')
    const number = (top.get(prefix) ?? 0) + 1
    if (number > BOX_NUMBER_MAX) return hold(`${prefix} has reached 999. Check which letters to use next.`)
    top.set(prefix, number)
    return { ...row, name: prefix + number, reason: null }
  })
}
