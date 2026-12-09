/**
 * photo-share's own handler, run here over a made-up Drive and a made-up bucket. A filed photo's bytes are answered
 * only when its Drive file is a picture inside the job's own photo folders, and a bucket copy only from the object
 * named by the photo's own id. Drive's bytes are asked for after the check passes, never before.
 */
import { createHash } from 'node:crypto'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeClient, makeFakeDb, type FakeDb } from '../../test/edgeFakeDb'

type Handler = (req: Request) => Promise<Response>
interface Node {
  name: string
  mimeType: string
  parents: string[]
}
const box: { handler: Handler | null; db: FakeDb; drive: Record<string, Node>; bucket: Record<string, string>; fetched: string[]; downloaded: string[] } = {
  handler: null,
  db: makeFakeDb(),
  drive: {},
  bucket: {},
  fetched: [],
  downloaded: [],
}

vi.mock('https://deno.land/std@0.168.0/http/server.ts', () => ({ serve: (h: Handler) => void (box.handler = h) }))
vi.mock('https://esm.sh/@supabase/supabase-js@2', () => ({
  createClient: () => ({
    ...fakeClient(box.db, {}, () => null),
    storage: {
      from: () => ({
        download: async (path: string) => {
          box.downloaded.push(path)
          const bytes = box.bucket[path]
          return { data: bytes ? new Blob([bytes], { type: 'image/jpeg' }) : null, error: bytes ? null : { message: 'not found' } }
        },
      }),
    },
  }),
}))
// The service account's token is not signed here: the made-up Drive below takes any.
vi.mock('../../../supabase/functions/_shared/driveUpload.ts', async (original) => ({ ...(await original<Record<string, unknown>>()), googleAccessToken: async () => 'made-up-token' }))

const ENV: Record<string, string> = { SUPABASE_URL: 'http://127.0.0.1:9', SUPABASE_SERVICE_ROLE_KEY: 'service-key', SUPABASE_ANON_KEY: 'anon-key', GOOGLE_SERVICE_ACCOUNT_JSON: '{}' }
// A Deno file: loaded by path at run time, so the app's typecheck does not follow it into Deno's globals.
const FUNCTION_FILE = '../../../supabase/functions/photo-share/index.ts'

const FOLDER = 'application/vnd.google-apps.folder'
const TOKEN = 'made_up_link_token_22c'
const JOB = '3f2b6c1e-0d4a-4c8e-9b7a-1a2b3c4d5e6f'
const OTHER_JOB = '0b9a8c7d-6e5f-4a3b-9c2d-1e0f9a8b7c6d'
const P = {
  inPictures: '7a1c2d3e-4f50-4a6b-8c7d-9e0f1a2b3c41',
  inOtherJob: '7a1c2d3e-4f50-4a6b-8c7d-9e0f1a2b3c42',
  aPaper: '7a1c2d3e-4f50-4a6b-8c7d-9e0f1a2b3c43',
  inTwin: '7a1c2d3e-4f50-4a6b-8c7d-9e0f1a2b3c44',
  waiting: '7a1c2d3e-4f50-4a6b-8c7d-9e0f1a2b3c45',
  otherObject: '7a1c2d3e-4f50-4a6b-8c7d-9e0f1a2b3c46',
  goneFromDrive: '7a1c2d3e-4f50-4a6b-8c7d-9e0f1a2b3c47',
}
const JOB_FOLDER = 'job-folder-00000000000001'
const PICTURES = 'pictures-folder-000000001'
const link = (id: string) => `https://drive.google.com/drive/folders/${id}`
const note = (id: string, over: Record<string, unknown> = {}) => ({ id, job_id: JOB, description: 'ZZ Test photo', storage_path: `${JOB}/${id}.jpg`, drive_file_id: null, added_at: '2026-12-09T18:00:00.000Z', ...over })

const realFetch = globalThis.fetch
beforeAll(async () => {
  ;(globalThis as unknown as { Deno: unknown }).Deno = { env: { get: (k: string) => ENV[k] } }
  // Drive alone is reached, and it is a made-up tree: one file's facts, or its bytes.
  globalThis.fetch = (async (input: unknown) => {
    const url = new URL(String(input))
    if (url.origin !== 'https://www.googleapis.com' || !url.pathname.startsWith('/drive/v3/files/')) throw new Error(`unexpected fetch ${String(input)}`)
    const id = decodeURIComponent(url.pathname.slice('/drive/v3/files/'.length))
    const node = box.drive[id]
    const media = url.searchParams.get('alt') === 'media'
    box.fetched.push(`${media ? 'bytes' : 'facts'} ${id}`)
    if (!node) return new Response(JSON.stringify({ error: { message: 'File not found' } }), { status: 404 })
    if (media) return new Response(`bytes of ${id}`, { status: 200, headers: { 'Content-Type': node.mimeType, 'Content-Length': String(`bytes of ${id}`.length) } })
    return new Response(JSON.stringify({ id, name: node.name, mimeType: node.mimeType, parents: node.parents }), { status: 200 })
  }) as unknown as typeof fetch
  await import(/* @vite-ignore */ FUNCTION_FILE)
})
afterAll(() => {
  globalThis.fetch = realFetch
})
beforeEach(() => {
  box.db = makeFakeDb()
  box.fetched = []
  box.downloaded = []
  box.drive = {
    customer: { name: 'ZZ Test Customer', mimeType: FOLDER, parents: ['root'] },
    [JOB_FOLDER]: { name: 'ZZ4101 · ZZ Test Job', mimeType: FOLDER, parents: ['customer'] },
    [PICTURES]: { name: 'Customer Pictures', mimeType: FOLDER, parents: [JOB_FOLDER] },
    twin: { name: 'ZZ4101 · ZZ Test Job', mimeType: FOLDER, parents: ['customer'] },
    'twin-pictures': { name: 'Customer Pictures', mimeType: FOLDER, parents: ['twin'] },
    'other-job': { name: 'ZZ4102 · ZZ Test Other Job', mimeType: FOLDER, parents: ['customer'] },
    'other-pictures': { name: 'Customer Pictures', mimeType: FOLDER, parents: ['other-job'] },
    'file-in-pictures': { name: 'a.jpg', mimeType: 'image/jpeg', parents: [PICTURES] },
    'file-in-other-job': { name: 'b.jpg', mimeType: 'image/jpeg', parents: ['other-pictures'] },
    'file-a-paper': { name: 'contract.pdf', mimeType: 'application/pdf', parents: [PICTURES] },
    'file-in-twin': { name: 'c.png', mimeType: 'image/png', parents: ['twin-pictures'] },
  }
  box.bucket = { [`${JOB}/${P.waiting}.jpg`]: 'the waiting shot', [`${JOB}/${P.goneFromDrive}.jpg`]: 'the copy the sweep has not let go', [`${OTHER_JOB}/${P.waiting}.jpg`]: 'another job’s shot' }
  box.db.tables.job_photo_shares = [
    { id: 's1', token_hash: createHash('sha256').update(TOKEN).digest('hex'), job_id: JOB, photo_ids: Object.values(P), made_at: '2026-12-09T18:00:00.000Z', ends_at: '2999-01-01T00:00:00.000Z', cut_at: null },
  ]
  box.db.tables.jobs_ledger = [{ id: JOB, job_name: 'ZZ Test Job', job_pictures_link: link(PICTURES), google_drive_link: link(JOB_FOLDER) }]
  box.db.tables.job_photo_notes = [
    note(P.inPictures, { drive_file_id: 'file-in-pictures' }),
    note(P.inOtherJob, { drive_file_id: 'file-in-other-job' }),
    note(P.aPaper, { drive_file_id: 'file-a-paper' }),
    note(P.inTwin, { drive_file_id: 'file-in-twin' }),
    note(P.waiting),
    note(P.otherObject, { storage_path: `${OTHER_JOB}/${P.waiting}.jpg` }),
    note(P.goneFromDrive, { drive_file_id: 'file-no-longer-there' }),
  ]
})

async function photo(id: string) {
  const res = await box.handler!(new Request(`http://localhost/functions/v1/photo-share?t=${TOKEN}&p=${id}`))
  return { status: res.status, type: res.headers.get('Content-Type'), text: await res.text() }
}

describe('photo-share answers a photo only from the job’s own pictures', () => {
  it('a filed photo in the job’s pictures folder comes from Drive, as a picture', async () => {
    const res = await photo(P.inPictures)
    expect(res).toEqual({ status: 200, type: 'image/jpeg', text: 'bytes of file-in-pictures' })
    expect(box.fetched).toEqual(['facts file-in-pictures', 'bytes file-in-pictures'])
    expect(box.downloaded).toEqual([])
  })

  it('a filed photo whose file sits in another job’s folder is unknown, and its bytes are never asked for', async () => {
    box.db.tables.job_photo_notes!.find((n) => n.id === P.inOtherJob)!.storage_path = null
    const res = await photo(P.inOtherJob)
    expect(res.status).toBe(404)
    expect(JSON.parse(res.text)).toEqual({ kind: 'off', why: 'unknown' })
    expect(box.fetched.some((f) => f.startsWith('bytes'))).toBe(false)
    expect(box.downloaded).toEqual([])
  })

  it('a filed file that is not a picture is unknown, though it sits in the job’s folder', async () => {
    box.db.tables.job_photo_notes!.find((n) => n.id === P.aPaper)!.storage_path = null
    const res = await photo(P.aPaper)
    expect(res.status).toBe(404)
    expect(box.fetched).toEqual(['facts file-a-paper'])
  })

  it('a photo filed in a second folder of the job’s own name still reads', async () => {
    const res = await photo(P.inTwin)
    expect(res).toEqual({ status: 200, type: 'image/png', text: 'bytes of file-in-twin' })
  })

  it('a photo the sweep has not filed comes from the bucket, at the place named by its own id', async () => {
    const res = await photo(P.waiting)
    expect(res).toEqual({ status: 200, type: 'image/jpeg', text: 'the waiting shot' })
    expect(box.downloaded).toEqual([`${JOB}/${P.waiting}.jpg`])
    expect(box.fetched).toEqual([])
  })

  it('a row that names another photo’s object is unknown, and the bucket is never asked', async () => {
    const res = await photo(P.otherObject)
    expect(res.status).toBe(404)
    expect(box.downloaded).toEqual([])
  })

  it('a filed photo Drive no longer shows falls back to its own bucket copy while that is there', async () => {
    const res = await photo(P.goneFromDrive)
    expect(res).toEqual({ status: 200, type: 'image/jpeg', text: 'the copy the sweep has not let go' })
    expect(box.fetched).toEqual(['facts file-no-longer-there'])
    expect(box.downloaded).toEqual([`${JOB}/${P.goneFromDrive}.jpg`])
  })

  it('a photo the link does not hold, and a link turned off, answer as before', async () => {
    expect((await photo('99999999-9999-4999-8999-999999999999')).status).toBe(404)
    box.db.tables.job_photo_shares![0]!.cut_at = '2026-12-09T19:00:00.000Z'
    const res = await photo(P.inPictures)
    expect(res.status).toBe(410)
    expect(box.fetched).toEqual([])
  })
})
