import { phoneTabRows, type PhoneTabRows } from '../phoneLayout/phoneTabRows'

/**
 * How the People page draws its two rows of tabs.
 *
 * On a phone both rows are one sliding line each, with the new phone layout's switch off too. The desk rows did not
 * fit one: the six sections shared their line with the title and had 274 px for 637 px of words, with no mark that
 * more lay to the side, and a view's pill stood 27 px tall (the phone walk of 2026-12-25). The sliding line fades
 * the edge that holds more and gives each press a thumb's height.
 *
 * With the switch off the title is not drawn on a phone. The sections need the whole line, and the first of them
 * reads *People*. It stays in the page for a screen reader. With the switch on the trial's own rule holds
 * (`phoneTabRows`: the title is left to the top bar while it names the page), and a desk reads that rule as it did.
 */
export function peopleTabRows(input: { narrow: boolean; phoneLayoutOn: boolean; barNamesPage: boolean }): PhoneTabRows {
  if (input.narrow && !input.phoneLayoutOn) return { oneLine: true, titleDrawn: false }
  return phoneTabRows({ phoneLayoutOn: input.phoneLayoutOn, barNamesPage: input.barNamesPage })
}
