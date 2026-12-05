/**
 * The screens that draw a clock session's times read the company's clock (findings 884 and 888, punch list #473).
 * Each of these wrote a clock in or a clock out with `toLocaleTimeString`, which is the device's time zone, while
 * the gap line and the clock bar beside them wrote the company's. On a device in another zone one session read an
 * hour or more apart between two parts of one page. They write a time through `formatDenverTimeOnly` now, and this
 * holds them to it. A new screen that draws a session's times joins the list.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const SCREENS = [
  // People → Hours: the Clock sessions table, the day view over it, and the windows opened from them.
  'src/components/clock-sessions/ClockSessionsTable.tsx',
  'src/components/DashboardTeamActiveClockStrip.tsx',
  'src/components/PeopleHoursDayAuditModal.tsx',
  'src/components/HoursUnassignedModal.tsx',
  'src/components/map/ClockedInMapModal.tsx',
  // The Dashboard's My Team, which draws the same table and its own list of the day's sessions.
  'src/components/DashboardMyTeamSection.tsx',
] as const

describe('the screens that draw a clock session’s times', () => {
  for (const file of SCREENS) {
    it(`${file} writes no time on the device’s clock`, () => {
      const text = readFileSync(resolve(process.cwd(), file), 'utf8')
      expect(text).not.toMatch(/\.toLocaleTimeString\(/)
      expect(text).toContain('formatDenverTimeOnly')
    })
  }
})
