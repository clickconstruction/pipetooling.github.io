import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { BIDS_TABS } from '../bids/bidsTabAccess'
import { deskFromSearch } from '../bridge/doors'
import { MATERIALS_TABS } from '../materials/materialsTabs'
import { appRoutePathsFromSource, pathMatchesRoute } from '../twins/appDirectoryCheck'
import { consoleSteps } from './consoleChain'

/** The doors of the chain, held to the app: a door that opens nothing is a dead press on the owner's page. */
const routes = appRoutePathsFromSource(readFileSync(resolve(__dirname, '../../App.tsx'), 'utf8'))
const doors = consoleSteps().flatMap(({ step }) => (step.people.kind === 'line' && step.people.door ? [{ key: step.key, to: step.people.door.to }] : []))

describe('the chain’s doors open pages of the app', () => {
  it('reads the real route table and a door for every line a person works', () => {
    expect(routes).toContain('/bids')
    expect(doors).toHaveLength(47)
  })

  it('opens a route the router serves, every door', () => {
    for (const d of doors) {
      const path = new URL(d.to, 'https://app.example').pathname
      expect(routes.some((r) => pathMatchesRoute(path, r)), `${d.key} opens ${path}`).toBe(true)
    }
  })

  it('opens a tab the Bids page knows, every Bids door', () => {
    const bids = doors.filter((d) => d.to.startsWith('/bids'))
    expect(bids.length).toBeGreaterThan(8)
    for (const d of bids) {
      const tab = new URL(d.to, 'https://app.example').searchParams.get('tab')
      expect((BIDS_TABS as ReadonlyArray<string>).includes(tab ?? ''), `${d.key} opens ?tab=${tab}`).toBe(true)
    }
  })

  it('opens a tab the Materials page knows', () => {
    for (const d of doors.filter((x) => x.to.startsWith('/materials'))) {
      const tab = new URL(d.to, 'https://app.example').searchParams.get('tab')
      expect((MATERIALS_TABS as ReadonlyArray<string>).includes(tab ?? ''), `${d.key} opens ?tab=${tab}`).toBe(true)
    }
  })

  it('opens a step’s desk on the Bridge by its own address, and Soft numbers by its door', () => {
    const bridge = doors.filter((d) => d.to.startsWith('/bridge'))
    expect(new Set(bridge.map((d) => d.to))).toEqual(new Set(['/bridge?desk=build', '/bridge?desk=bill', '/bridge?desk=collect', '/bridge?door=soft']))
    expect(bridge.filter((d) => d.to.startsWith('/bridge?desk='))).toHaveLength(8)
    // Every desk a door names is one the Bridge opens from its address.
    for (const d of bridge.filter((x) => x.to.includes('desk='))) expect(deskFromSearch(new URL(d.to, 'https://app.example').searchParams.get('desk')), d.key).not.toBeNull()
  })
})
