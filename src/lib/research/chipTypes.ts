/**
 * The chip a research screen draws beside a name or a permit: its words and its tone. Types alone, in a
 * file of their own, so a kernel the edge copy holds (`nameAnswers.ts`, read by `permit-research`) can
 * name them without the panel's code (`bidSitePanel.ts`, which exports them again).
 */
export type ChipTone = 'green' | 'amber' | 'red' | 'grey' | 'blue'
export type Chip = { words: string; tone: ChipTone }
