import { beforeEach, describe, expect, it, vi } from 'vitest'

const io = vi.hoisted(() => ({ loadBuilderContacts: vi.fn() }))
vi.mock('./permitResearchIo', () => io)

import { RESEARCH_CITIES } from './permitResearch'
import { forgetPeopleForSearch, loadPeopleForSearch } from './personSearchIo'

const LINES = [{ key: 'sablecreekconstruction', contact: 'Dana Whitlock, Sable Creek Construction', permits: 6, open: 4, last_permit_on: '2026-11-09', declared: null, declared_permits: 0, cities: ['Austin'] }]

beforeEach(() => {
  forgetPeopleForSearch()
  io.loadBuilderContacts.mockReset().mockResolvedValue(LINES)
})

describe('the people for the search, read once a session', () => {
  it('reads every city once for a reader and hands the same answer after', async () => {
    const first = await loadPeopleForSearch('u1')
    expect(first).toEqual([{ key: 'danawhitlock', name: 'Dana Whitlock', permits: 6, companies: ['Sable Creek Construction'], companyKeys: ['sablecreekconstruction'] }])
    expect(await loadPeopleForSearch('u1')).toBe(first)
    expect(io.loadBuilderContacts).toHaveBeenCalledTimes(1)
    expect(io.loadBuilderContacts).toHaveBeenCalledWith(RESEARCH_CITIES)
  })

  it('reads afresh for another reader', async () => {
    await loadPeopleForSearch('u1')
    await loadPeopleForSearch('u2')
    expect(io.loadBuilderContacts).toHaveBeenCalledTimes(2)
  })

  it('is an empty list before the read is on the database', async () => {
    io.loadBuilderContacts.mockResolvedValue(null)
    expect(await loadPeopleForSearch('u1')).toEqual([])
  })

  it('is an empty list when the read fails, and asks again the next time', async () => {
    io.loadBuilderContacts.mockRejectedValueOnce(new Error('no signal'))
    expect(await loadPeopleForSearch('u1')).toEqual([])
    expect(await loadPeopleForSearch('u1')).toHaveLength(1)
    expect(io.loadBuilderContacts).toHaveBeenCalledTimes(2)
  })
})
