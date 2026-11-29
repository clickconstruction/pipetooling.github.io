import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * A card's title says *(dev)* only while it is a dev's alone (finding 470, punch list #188). Since v2.6755 the owner
 * opens Assistant hours visibility and Bulk hours alert on Settings → People & teams, and both titles still said
 * *(dev)*. This reads the tab's own gate, so a card that goes back to a dev alone, or a third card given to the owner,
 * is met here.
 */
const read = (file: string) => readFileSync(`src/components/settings/${file}`, 'utf8')

describe('the owner’s cards on Settings → People & teams', () => {
  const tab = read('SettingsPeopleTab.tsx')
  const start = tab.indexOf('{isOwnerOrDev(myRole) && (')
  const ownersBlock = tab.slice(start, tab.indexOf('</>', start))
  const cards = [...ownersBlock.matchAll(/<(\w+) \/>/g)].map((m) => m[1] ?? '')

  it('reads the cards the tab draws for the owner with a dev', () => {
    expect(start).toBeGreaterThan(-1)
    expect(cards).toEqual(['AssistantHoursWindowSettingsBlock', 'QuickAddSettingsBlock', 'TypedHoursSwitchBlock', 'BulkHoursAlertSettingsBlock'])
  })

  it('none of them says (dev) in the words it draws', () => {
    for (const card of cards) {
      // Words a person reads: a line of JSX text. Comments and code may still say dev.
      const drawn = read(`${card}.tsx`)
        .split('\n')
        .filter((line) => /^\s*[A-Z][^=;{}()]*\(dev\)\s*$/.test(line))
      expect(drawn, card).toEqual([])
    }
  })

  it('the two that said it are named as the guides name them', () => {
    expect(read('AssistantHoursWindowSettingsBlock.tsx')).toMatch(/^\s*Assistant hours visibility$/m)
    expect(read('BulkHoursAlertSettingsBlock.tsx')).toMatch(/^\s*Bulk hours alert$/m)
  })
})
