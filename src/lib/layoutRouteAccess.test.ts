import { describe, expect, it } from 'vitest'
import { isPathAllowedForRole, layoutLeavesReaderHere } from './layoutRouteAccess'
import { canSeeAgreements } from './documents/agreementsLedger'
import { ROLES } from './userRoles'

describe('isPathAllowedForRole', () => {
  // /help lives in duplicated allow-lists (Layout.tsx + layoutRouteAccess.ts);
  // this guards against forgetting a role when either copy changes.
  it('allows /help for every role', () => {
    for (const role of ROLES) {
      expect(isPathAllowedForRole(role, '/help', false), `role ${role}`).toBe(true)
      expect(isPathAllowedForRole(role, '/help', true), `role ${role} (prospects)`).toBe(true)
    }
  })

  it('allows /training and a course under it for every role (v2.5592: the Dashboard card sent a helper to the course and the guard bounced them home)', () => {
    for (const role of ROLES) {
      expect(isPathAllowedForRole(role, '/training', false), role).toBe(true)
      expect(isPathAllowedForRole(role, '/training/osha-30-refresher', false), role).toBe(true)
      expect(isPathAllowedForRole(role, '/training/osha-30-refresher/', true), role).toBe(true)
    }
  })

  it('allows /my-logbook for every role (v2.6502: the guard bounced a helper the office had shown their logbook)', () => {
    for (const role of ROLES) {
      expect(isPathAllowedForRole(role, '/my-logbook', false), role).toBe(true)
      expect(isPathAllowedForRole(role, '/my-logbook', true), `${role} (prospects)`).toBe(true)
    }
  })

  it('allows /settings and /dashboard for every role', () => {
    for (const role of ROLES) {
      expect(isPathAllowedForRole(role, '/settings', false), `role ${role}`).toBe(true)
      expect(isPathAllowedForRole(role, '/dashboard', false), `role ${role}`).toBe(true)
    }
  })

  it('/map (v2.4897): dev, leader, assistant, controller and estimator open it; superintendent, primary and sub-like are bounced', () => {
    for (const role of ['dev', 'master_technician', 'assistant', 'controller', 'estimator'] as const) {
      expect(isPathAllowedForRole(role, '/map', false), `role ${role}`).toBe(true)
    }
    for (const role of ['superintendent', 'primary', 'subcontractor', 'helpers'] as const) {
      expect(isPathAllowedForRole(role, '/map', false), `role ${role}`).toBe(false)
    }
  })

  it('/roadmap (Tier-2 #41): primary and the staff roles pass; sub-like, estimator, superintendent are bounced', () => {
    expect(isPathAllowedForRole('primary', '/roadmap', false)).toBe(true)
    expect(isPathAllowedForRole('dev', '/roadmap', false)).toBe(true)
    expect(isPathAllowedForRole('subcontractor', '/roadmap', false)).toBe(false)
    expect(isPathAllowedForRole('helpers', '/roadmap', false)).toBe(false)
    expect(isPathAllowedForRole('estimator', '/roadmap', false)).toBe(false)
    expect(isPathAllowedForRole('superintendent', '/roadmap', false)).toBe(false)
  })

  it('still restricts role-specific paths', () => {
    expect(isPathAllowedForRole('subcontractor', '/banking', false)).toBe(false)
    expect(isPathAllowedForRole('primary', '/schedule-dispatch', false)).toBe(false)
    expect(isPathAllowedForRole('superintendent', '/banking', false)).toBe(false)
    expect(isPathAllowedForRole('dev', '/banking', false)).toBe(true)
  })

  it('returns false for a null role', () => {
    expect(isPathAllowedForRole(null, '/help', false)).toBe(false)
  })
})

describe('deep links into allowed roots (v2.2325: allowlists were exact-match and bounced subpaths)', () => {
  it('allows subpaths under an allowed root', () => {
    expect(isPathAllowedForRole('superintendent', '/estimates/123', false)).toBe(true)
    expect(isPathAllowedForRole('superintendent', '/workflows/abc', false)).toBe(true)
    expect(isPathAllowedForRole('primary', '/estimates/123', false)).toBe(true)
    // v2.2836: primaries lost /workflows — the steps SELECT policy has no primary branch, so the
    // page was always "No steps assigned to you"; Layout now redirects like it does for /projects.
    expect(isPathAllowedForRole('primary', '/workflows/abc', false)).toBe(false)
    expect(isPathAllowedForRole('primary', '/workflows', false)).toBe(false)
    expect(isPathAllowedForRole('subcontractor', '/checklist/', false)).toBe(true)
    expect(isPathAllowedForRole('helpers', '/my-statement/weekly', false)).toBe(true)
  })

  it('the "/" entry only matches itself — it must not allow everything', () => {
    expect(isPathAllowedForRole('subcontractor', '/', false)).toBe(true)
    expect(isPathAllowedForRole('subcontractor', '/banking', false)).toBe(false)
    expect(isPathAllowedForRole('subcontractor', '/estimates/123', false)).toBe(false)
  })

  it('a subpath does not unlock a different root by prefix accident', () => {
    // '/jobs' must not admit '/jobs-admin'-style siblings, only '/jobs/...'
    expect(isPathAllowedForRole('superintendent', '/jobsx', false)).toBe(false)
    expect(isPathAllowedForRole('primary', '/bidsx', false)).toBe(false)
  })
})

describe('superintendent (v2.2325: nav dead ends — dispatch-mode shell stays staff-only)', () => {
  it('keeps /dispatch-mode* blocked', () => {
    for (const p of ['/dispatch-mode', '/dispatch-mode/schedule', '/dispatch-mode/inbox', '/dispatch-mode/customers', '/dispatch-mode/po']) {
      expect(isPathAllowedForRole('superintendent', p, false), p).toBe(false)
    }
  })
  it('keeps /customers and /people blocked, allows the documented pages', () => {
    expect(isPathAllowedForRole('superintendent', '/customers', false)).toBe(false)
    expect(isPathAllowedForRole('superintendent', '/people', false)).toBe(false)
    for (const p of ['/jobs', '/bids', '/estimates', '/documents', '/schedule-dispatch', '/materials']) {
      expect(isPathAllowedForRole('superintendent', p, false), p).toBe(true)
    }
  })
})

describe('estimator (v2.2920: /people gate matches the ACCESS_CONTROL matrix — J32-N5)', () => {
  it('blocks /people and its subpaths; the documented estimator pages stay open', () => {
    expect(isPathAllowedForRole('estimator', '/people', false)).toBe(false)
    expect(isPathAllowedForRole('estimator', '/people/', false)).toBe(false)
    for (const p of ['/dashboard', '/bids', '/estimates', '/customers', '/materials', '/documents', '/map', '/calendar', '/checklist', '/settings', '/tally', '/help']) {
      expect(isPathAllowedForRole('estimator', p, false), p).toBe(true)
    }
  })
  it('opens GC projects (door 1, v2.4832) and keeps the field roles out', () => {
    expect(isPathAllowedForRole('estimator', '/gc', false)).toBe(true)
    for (const role of ['subcontractor', 'helpers', 'primary', 'superintendent'] as const) {
      expect(isPathAllowedForRole(role, '/gc', false), role).toBe(false)
    }
  })
  it('opens Messages (residential R2) for the office team and keeps the field roles out, as canOpenMessages does', () => {
    for (const role of ['dev', 'master_technician', 'assistant', 'controller', 'estimator'] as const) {
      expect(isPathAllowedForRole(role, '/messages', false), role).toBe(true)
    }
    for (const role of ['subcontractor', 'helpers', 'primary', 'superintendent'] as const) {
      expect(isPathAllowedForRole(role, '/messages', false), role).toBe(false)
    }
  })
  it('keeps the Prospects flag behaviour', () => {
    // Research (punch list #292): the path is open to every estimator; the page keeps the calling deck behind the flag.
    expect(isPathAllowedForRole('estimator', '/prospects', false)).toBe(true)
    expect(isPathAllowedForRole('estimator', '/prospects', true)).toBe(true)
  })
})

describe('job-mode tab paths (v2.911 fix: allowlists bounced field roles)', () => {
  const jobModePaths = ['/job-mode/schedule', '/job-mode/inbox', '/job-mode/customers']
  it('allowed for every Job-Mode-eligible restricted role', () => {
    for (const role of ['subcontractor', 'helpers', 'primary', 'superintendent', 'estimator'] as const) {
      for (const p of jobModePaths) {
        expect(isPathAllowedForRole(role, p, false), `${role} ${p}`).toBe(true)
      }
    }
  })
})

describe('Banking is controller and above (v2.3305)', () => {
  it('bounces a plain assistant off /banking but nowhere else', () => {
    expect(isPathAllowedForRole('assistant', '/banking', false)).toBe(false)
    expect(isPathAllowedForRole('assistant', '/banking/', false)).toBe(false)
    expect(isPathAllowedForRole('assistant', '/accounts-receivable', false)).toBe(true)
    expect(isPathAllowedForRole('assistant', '/tally', false)).toBe(true)
    expect(isPathAllowedForRole('assistant', '/quickfill', false)).toBe(true)
  })

  it('keeps /banking for dev, master_technician and controller', () => {
    expect(isPathAllowedForRole('controller', '/banking', false)).toBe(true)
    expect(isPathAllowedForRole('master_technician', '/banking', false)).toBe(true)
    expect(isPathAllowedForRole('dev', '/banking', false)).toBe(true)
  })
})

describe('the box label\'s door /b/:code (v2.6796, punch list #294: every field role was bounced to the Dashboard)', () => {
  it('lets a helper, a subcontractor, a primary and a superintendent land on a scanned box, with or without the dash', () => {
    for (const role of ['subcontractor', 'helpers', 'primary', 'superintendent'] as const) {
      for (const p of ['/b/4f2a9c18', '/b/4f2a-9c18', '/b/4F2A9C18']) {
        expect(isPathAllowedForRole(role, p, false), `${role} ${p}`).toBe(true)
      }
    }
  })
})

describe('a site\'s link and the layout\'s guard (finding 1053, punch list #439: a helper was sent to the Dashboard with no word)', () => {
  const LINK = '?tab=agreements&site=k7q2m9x4t3hd'
  const MADE_UP = '?tab=agreements&site=not-an-id'

  it('leaves a helper and a subcontractor on a site\'s link, a real id and a made-up one alike', () => {
    for (const role of ['helpers', 'subcontractor'] as const) {
      expect(layoutLeavesReaderHere(role, '/documents', LINK, false), `${role}, a real id`).toBe(true)
      expect(layoutLeavesReaderHere(role, '/documents', MADE_UP, false), `${role}, a made-up id`).toBe(true)
      expect(layoutLeavesReaderHere(role, '/documents/', LINK, false), `${role}, a trailing slash`).toBe(true)
    }
  })

  it('still sends them home from every other Documents address, and from a link\'s words on another page', () => {
    for (const role of ['helpers', 'subcontractor'] as const) {
      for (const [pathname, search] of [
        ['/documents', ''],
        ['/documents', '?tab=agreements'],
        ['/documents', '?tab=agreements&site='],
        ['/documents', '?tab=company&site=k7q2m9x4t3hd'],
        ['/documents/sent', LINK],
        ['/jobs', LINK],
        ['/banking', LINK],
      ] as const) {
        expect(layoutLeavesReaderHere(role, pathname, search, false), `${role} at ${pathname}${search}`).toBe(false)
      }
    }
  })

  it('gives them no Documents page: a nav link, a pin and a search door still read the page as not theirs', () => {
    for (const role of ['helpers', 'subcontractor'] as const) {
      expect(isPathAllowedForRole(role, '/documents', false), role).toBe(false)
    }
  })

  it('lets a link through only for a login the page refuses: none of them has the Agreements tab', () => {
    const through = ROLES.filter((role) => !isPathAllowedForRole(role, '/documents', false) && layoutLeavesReaderHere(role, '/documents', LINK, false))
    expect(through.sort()).toEqual(['helpers', 'subcontractor'])
    expect(through.filter((role) => canSeeAgreements(role))).toEqual([])
  })

  it('answers as the page rule does everywhere else, for every role', () => {
    for (const role of ROLES) {
      for (const pathname of ['/dashboard', '/documents', '/jobs', '/map', '/banking', '/people', '/']) {
        expect(layoutLeavesReaderHere(role, pathname, '', false), `${role} at ${pathname}`).toBe(isPathAllowedForRole(role, pathname, false))
      }
    }
    expect(layoutLeavesReaderHere(null, '/documents', LINK, false)).toBe(false)
  })
})

describe('machine labels', () => {
  it.each(ROLES)('keeps %s on the label after sign-in', (role) => {
    for (const path of ['/m/E12KX040', '/m/e12-kx040/']) {
      expect(layoutLeavesReaderHere(role, path, '', false)).toBe(true)
    }
  })

  it('keeps sign-in and the existing page rules for everything around the label', () => {
    expect(layoutLeavesReaderHere(null, '/m/E12KX040', '', false)).toBe(false)
    for (const role of ['helpers', 'subcontractor', 'primary', 'superintendent', 'estimator'] as const) {
      for (const path of ['/m', '/m/', '/m/---', '/m/E12KX040/edit', '/machines', '/people']) {
        expect(layoutLeavesReaderHere(role, path, '', false), role + ' ' + path).toBe(false)
      }
    }
  })
})
