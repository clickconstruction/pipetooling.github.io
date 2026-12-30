import { beforeEach, describe, expect, it, vi } from 'vitest'
import { archiveChoices, findQuestionSources, openQuestionSource, sourceRef } from './discoverySources'
import { archiveSearch } from './matterArchiveIo'
import type { ArchiveItem, ArchivePage } from './matterArchive'

vi.mock('./matterArchiveIo', () => ({ archiveSearch: vi.fn() }))

const row = {
  id: 'saved', subject: 'Estimate', sender: 'Supplier', recipients: ['Office'], digest: 'abc',
  body: 'Please check the quantities.',
  files: [
    { part_id: 'file-1', available: false, name: 'missing.pdf' },
    { part_id: 'file-2', available: true, name: 'quote.pdf', mime_type: 'application/pdf', content_base64: 'YWJj' },
  ],
} as ArchiveItem
const page = { items:[row], total:14 } as ArchivePage
const choices = archiveChoices(row)
const email = choices[0]!
const attachment = choices[1]!

describe('discovery sources', () => {
  beforeEach(() => { vi.mocked(archiveSearch).mockReset().mockResolvedValue(page) })
  it('paginates by message, offers available parts and only submits a reference', async () => {
    const result = await findQuestionSources('case','archive','Estimate',12)
    expect(result.choices).toEqual([email,attachment])
    expect(result.more).toBe(true)
    expect(sourceRef(attachment)).toEqual({kind:'archive',id:'saved',part_id:'file-2'})
    expect(archiveSearch).toHaveBeenCalledWith('case',{q:'Estimate',view:'all',limit:12,offset:12})
  })
  it('opens the exact file with its parent mail, keeping file content out of message previews', async () => {
    expect(await openQuestionSource('case',email)).toEqual({text:'Supplier → Office\n\nPlease check the quantities.'})
    const part = await openQuestionSource('case',attachment)
    expect(archiveSearch).toHaveBeenLastCalledWith('case',{id:'saved'})
    expect(part.file?.size).toBe(3)
    expect(part.file?.type).toBe('application/pdf')
  })
  it('fails closed on access loss, a changed digest or the wrong part', async () => {
    await expect(openQuestionSource('case',{...email,digest:'changed'})).rejects.toThrow()
    await expect(openQuestionSource('case',{...attachment,part_id:'file-1'})).rejects.toThrow()
    vi.mocked(archiveSearch).mockResolvedValueOnce({...page,items:[]})
    await expect(openQuestionSource('case',email)).rejects.toThrow()
  })
})
