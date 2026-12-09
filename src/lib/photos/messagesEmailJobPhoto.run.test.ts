/**
 * messages-email's own handler, run here on a job photo (punch list #501, step 6b): an office member's email from the
 * Job photos window carries a photo by its `job_photo_notes` row. The function reads the picture from the photo's own
 * bucket, or from Drive by the row's id once the sweep has filed it, and attaches it under the plain name the app gave.
 * It refuses a photo of another job, a row nobody added, a secret site and a tie that is not the photo's job, each in
 * words and before any line is written. Nothing is put into Drive.
 *
 * The database, the buckets, Drive and Resend are fakes: nothing is sent. Every person, address, job and photo is made up.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeClient, makeFakeDb, type FakeDb } from '../../test/edgeFakeDb'
import { fakeServiceAccountJson } from '../myMail/gmailMineFakes'
import { JOB_PHOTO_LINK_SECRET_WORDS } from './jobPhotoLink'
import { EMAIL_FILES_NOT_TAKEN } from './jobPhotoSend'

type Handler = (req: Request) => Promise<Response>
interface World {
  handler: Handler | null
  db: FakeDb
  /** Objects by `<bucket>/<path>`. */
  objects: Map<string, Uint8Array>
  downloads: string[]
  uploads: { at: string; bytes: number; type: string | undefined }[]
  rpcs: { name: string; args: unknown }[]
  rpcFails: Set<string>
  /** Drive's files by id, as `alt=media` hands them over. */
  drive: Map<string, Uint8Array>
  /** Every call to Google: the method and the address. */
  google: string[]
  resend: Record<string, unknown>[]
}
const world: World = { handler: null, db: makeFakeDb(), objects: new Map(), downloads: [], uploads: [], rpcs: [], rpcFails: new Set(), drive: new Map(), google: [], resend: [] }

/** The fake client with the two things the shared fake leaves out: the buckets, and an RPC that keeps its arguments. */
function client() {
  return {
    ...fakeClient(world.db, { 'office-jwt': 'u-office' }, () => 'office-jwt'),
    rpc: async (name: string, args?: unknown) => {
      world.db.calls.push(`rpc ${name}`)
      world.rpcs.push({ name, args })
      if (world.rpcFails.has(name)) return { data: null, error: { message: 'the read failed' } }
      return { data: world.db.rpcs[name] ?? null, error: null }
    },
    storage: {
      from: (bucket: string) => ({
        download: async (path: string) => {
          world.downloads.push(`${bucket}/${path}`)
          const bytes = world.objects.get(`${bucket}/${path}`)
          return bytes ? { data: new Blob([bytes as BlobPart]), error: null } : { data: null, error: { message: 'Object not found' } }
        },
        upload: async (path: string, bytes: Uint8Array, opts?: { contentType?: string }) => {
          world.uploads.push({ at: `${bucket}/${path}`, bytes: bytes.length, type: opts?.contentType })
          return { data: { path }, error: null }
        },
        remove: async () => ({ data: [], error: null }),
      }),
    },
  }
}

vi.mock('https://deno.land/std@0.168.0/http/server.ts', () => ({ serve: (h: Handler) => void (world.handler = h) }))
vi.mock('https://esm.sh/@supabase/supabase-js@2', () => ({ createClient: () => client() }))

const ENV: Record<string, string> = {
  SUPABASE_URL: 'http://127.0.0.1:9',
  SUPABASE_SERVICE_ROLE_KEY: 'service-key',
  SUPABASE_ANON_KEY: 'anon-key',
  RESEND_API_KEY: 'resend-key',
  EMAIL_FROM: 'ZZ Test App <team@noreply.example.com>',
}
// A Deno file: loaded by path at run time, so the app's typecheck does not follow it into Deno's globals.
const FUNCTION_FILE = '../../../supabase/functions/messages-email/index.ts'
const realFetch = globalThis.fetch

const fetchAll = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
  const href = String(input instanceof Request ? input.url : input)
  const jsonAnswer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
  if (href.startsWith('https://api.resend.com/')) {
    world.resend.push(JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>)
    return jsonAnswer(200, { id: `re_${world.resend.length}` })
  }
  // The function's best-effort rows of its own (the send log, the sent copy) are swallowed.
  if (href.startsWith(ENV.SUPABASE_URL!)) return jsonAnswer(201, {})
  world.google.push(`${init?.method ?? 'GET'} ${href}`)
  if (href === 'https://oauth2.googleapis.com/token') return jsonAnswer(200, { access_token: 'tok', token_type: 'Bearer', expires_in: 3600 })
  const file = /^https:\/\/www\.googleapis\.com\/drive\/v3\/files\/([^?]+)\?alt=media/.exec(href)
  const bytes = file ? world.drive.get(decodeURIComponent(file[1]!)) : undefined
  if (bytes) return new Response(bytes as BodyInit, { status: 200, headers: { 'Content-Type': 'image/jpeg', 'Content-Length': String(bytes.length) } })
  return jsonAnswer(404, { error: { message: 'File not found' } })
}

beforeAll(async () => {
  ENV.GOOGLE_SERVICE_ACCOUNT_JSON = await fakeServiceAccountJson()
  ;(globalThis as unknown as { Deno: unknown }).Deno = { env: { get: (k: string) => ENV[k] } }
  globalThis.fetch = fetchAll as typeof fetch
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  await import(/* @vite-ignore */ FUNCTION_FILE)
}, 30_000)
afterAll(() => {
  globalThis.fetch = realFetch
  vi.restoreAllMocks()
})

const CONTACT = '0f6c1a3e-2b4d-4e8f-9a1b-1c2d3e4f5a11'
const CHANNEL = '0f6c1a3e-2b4d-4e8f-9a1b-1c2d3e4f5a12'
const JOB = '5d0e7a3c-91b2-4f6e-8a47-2c3b4d5e6f70'
const OTHER_JOB = '9c8b7a6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d'
const PHOTO = '1a2b3c4d-0001-4a1b-8c2d-000000000001'
const PHOTO2 = '1a2b3c4d-0002-4a1b-8c2d-000000000002'
const DRIVE_ID = '1DriveFileOfPhotoTwoAbCdEf'
const NAME = 'zz-test-job-2417-photo-1.jpg'
const NAME2 = 'zz-test-job-2417-photo-2.jpg'

const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1])
const JPEG2 = Uint8Array.from([0xff, 0xd8, 0xff, 0xe1, 0, 0x18, 0x45, 0x78, 0x69, 0x66, 0, 0, 2, 2])
const base64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes))

const note = (id: string, over: Record<string, unknown> = {}) => ({ id, job_id: JOB, added_at: '2026-12-09T15:04:00.000Z', storage_path: `${JOB}/${id}.jpg`, drive_file_id: null, by_name: 'ZZ Test Tech', caption: 'Cleanout', ...over })
const photoAsk = (id: string, name: string) => ({ key: `jobphoto:${id}`, source: 'jobPhoto', ref: id, path: null, name, mime: '', way: 'file', page: null })

beforeEach(() => {
  world.db = makeFakeDb()
  world.objects = new Map([[`job-photo-notes/${JOB}/${PHOTO}.jpg`, JPEG]])
  world.downloads = []
  world.uploads = []
  world.rpcs = []
  world.rpcFails = new Set()
  world.drive = new Map()
  world.google = []
  world.resend = []
  world.db.tables.users = [{ id: 'u-office', name: 'ZZ Test Office', email: 'zz.office@example.com', read_only: false, is_sample: false, is_digital_twin: false, is_walk_tester: false, archived_at: null }]
  world.db.tables.app_settings = []
  world.db.tables.contact_channels = [{ id: CHANNEL, contact_id: CONTACT, kind: 'email', value: 'zz.customer@example.com' }]
  world.db.tables.contacts = [{ id: CONTACT, kind: 'customer', name: 'ZZ Test Customer', customer_id: null, customer_contact_person_id: null, gc_company_id: null, gc_company_person_id: null }]
  world.db.tables.messages = []
  world.db.tables.job_photo_notes = [note(PHOTO)]
  world.db.rpcs.gc_office_team = true
  world.db.rpcs.job_site_secret_core = false
})

const ASK = { contactId: CONTACT, channelId: CHANNEL, tie: { jobId: JOB, column: 'jobs_ledger_id' }, subject: 'Photos from ZZ Test Job 2417', body: 'Here is 1 photo from ZZ Test Job 2417.', signature: ['ZZ Test Office'] }

async function send(body: Record<string, unknown>) {
  const res = await world.handler!(new Request('http://localhost/functions/v1/messages-email', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer office-jwt' }, body: JSON.stringify(body) }))
  return { status: res.status, body: (await res.json()) as { ok?: boolean; messageId?: string; error?: string; words?: string } }
}

/** Nothing went and nothing was kept: no line, no copy of ours, no email, nothing asked of Drive. */
function expectNothingWritten() {
  expect(world.db.tables.messages).toEqual([])
  expect(world.db.writes).toEqual([])
  expect(world.uploads).toEqual([])
  expect(world.resend).toEqual([])
}

describe('messages-email, a job photo by its row (punch list #501, step 6b)', () => {
  it('reads a photo added a moment ago from its own bucket and attaches it under the plain name, with nothing put into Drive', async () => {
    const answer = await send({ ...ASK, files: [photoAsk(PHOTO, NAME)] })
    expect(answer).toMatchObject({ status: 200, body: { ok: true } })
    // The site is asked about before the photo's row is read, for the job the email is tied to.
    expect(world.rpcs.filter((r) => r.name === 'job_site_secret_core')).toEqual([{ name: 'job_site_secret_core', args: { p_job_id: JOB } }])
    expect(world.db.calls.indexOf('rpc job_site_secret_core')).toBeLessThan(world.db.calls.indexOf('select job_photo_notes'))
    expect(world.downloads).toEqual([`job-photo-notes/${JOB}/${PHOTO}.jpg`])
    // The email carries the picture, named by the job and never by who took it.
    expect(world.resend).toHaveLength(1)
    expect(world.resend[0]).toMatchObject({ to: ['zz.customer@example.com'], attachments: [{ filename: NAME, content: base64(JPEG) }] })
    expect(JSON.stringify(world.resend[0])).not.toContain('ZZ Test Tech')
    // Our copy for the thread sits with the line. Drive was not asked for anything: no file is put there.
    const line = world.db.tables.messages![0]!
    expect(line).toMatchObject({ id: answer.body.messageId, channel: 'email', direction: 'out', jobs_ledger_id: JOB })
    expect(world.uploads).toEqual([{ at: `message-attachments/out/${line.id}/1-${NAME}`, bytes: JPEG.length, type: 'image/jpeg' }])
    expect(world.google).toEqual([])
    const rows = world.db.writes.find((w) => w.table === 'message_attachments')!.values as unknown as Record<string, unknown>[]
    expect(rows).toEqual([{ message_id: line.id, sort_order: 0, kind: 'file', name: NAME, mime: 'image/jpeg', size_bytes: JPEG.length, bucket_path: `out/${line.id}/1-${NAME}`, sent_as: 'file', drive_file_id: null }])
  })

  it('reads a filed photo from Drive by the row’s own id once the sweep let the bucket copy go, and still puts nothing there', async () => {
    // As the sweep leaves a filed row: the Drive id kept, the bucket's path still on it, the object gone.
    world.db.tables.job_photo_notes = [note(PHOTO), note(PHOTO2, { drive_file_id: DRIVE_ID })]
    world.drive.set(DRIVE_ID, JPEG2)
    const answer = await send({ ...ASK, files: [photoAsk(PHOTO, NAME), photoAsk(PHOTO2, NAME2)] })
    expect(answer).toMatchObject({ status: 200, body: { ok: true } })
    expect(world.downloads).toEqual([`job-photo-notes/${JOB}/${PHOTO}.jpg`, `job-photo-notes/${JOB}/${PHOTO2}.jpg`])
    expect(world.resend[0]).toMatchObject({ attachments: [{ filename: NAME, content: base64(JPEG) }, { filename: NAME2, content: base64(JPEG2) }] })
    // One token and one read of that one file: every call to Google is a read.
    expect(world.google).toEqual(['POST https://oauth2.googleapis.com/token', `GET https://www.googleapis.com/drive/v3/files/${DRIVE_ID}?alt=media&supportsAllDrives=true`])
    const rows = world.db.writes.find((w) => w.table === 'message_attachments')!.values as unknown as Record<string, unknown>[]
    expect(rows.map((r) => [r.name, r.drive_file_id])).toEqual([[NAME, null], [NAME2, DRIVE_ID]])
    // The site is asked about once, however many photos go.
    expect(world.rpcs.filter((r) => r.name === 'job_site_secret_core')).toHaveLength(1)
  })

  it('refuses a photo of another job as one that is not there, and one whose id nobody has', async () => {
    world.db.tables.job_photo_notes = [note(PHOTO, { job_id: OTHER_JOB, storage_path: `${OTHER_JOB}/${PHOTO}.jpg` })]
    world.objects = new Map([[`job-photo-notes/${OTHER_JOB}/${PHOTO}.jpg`, JPEG]])
    const other = await send({ ...ASK, files: [photoAsk(PHOTO, NAME)] })
    expect(other).toEqual({ status: 404, body: { ok: false, error: 'notFound', words: `${NAME} is not a photo of this job.` } })
    const guessed = await send({ ...ASK, files: [photoAsk(PHOTO2, NAME)] })
    expect(guessed).toEqual(other)
    // The other job's picture was never read.
    expect(world.downloads).toEqual([])
    expectNothingWritten()
  })

  it('refuses the whole email when one photo of two is another job’s', async () => {
    world.db.tables.job_photo_notes = [note(PHOTO), note(PHOTO2, { job_id: OTHER_JOB })]
    const answer = await send({ ...ASK, files: [photoAsk(PHOTO, NAME), photoAsk(PHOTO2, NAME2)] })
    expect(answer).toEqual({ status: 404, body: { ok: false, error: 'notFound', words: `${NAME2} is not a photo of this job.` } })
    expectNothingWritten()
  })

  it('refuses a row nobody added, and a row with no picture kept', async () => {
    world.db.tables.job_photo_notes = [note(PHOTO, { added_at: null })]
    expect(await send({ ...ASK, files: [photoAsk(PHOTO, NAME)] })).toEqual({ status: 409, body: { ok: false, error: 'notAdded', words: `${NAME} was never added to the job, so it cannot go.` } })
    world.db.tables.job_photo_notes = [note(PHOTO, { storage_path: null })]
    expect(await send({ ...ASK, files: [photoAsk(PHOTO, NAME)] })).toEqual({ status: 422, body: { ok: false, error: 'noPicture', words: `${NAME} has no picture kept, so it cannot go.` } })
    expect(world.downloads).toEqual([])
    expectNothingWritten()
  })

  it('refuses at a secret site in the window’s own words, before any photo’s row is read', async () => {
    world.db.rpcs.job_site_secret_core = true
    const answer = await send({ ...ASK, files: [photoAsk(PHOTO, NAME)] })
    expect(answer).toEqual({ status: 403, body: { ok: false, error: 'secretSite', words: JOB_PHOTO_LINK_SECRET_WORDS } })
    expect(world.db.calls).not.toContain('select job_photo_notes')
    expect(world.downloads).toEqual([])
    expectNothingWritten()
  })

  it('refuses when the site could not be checked: a read that failed, or one that answered nothing', async () => {
    const unread = { status: 503, body: { ok: false, error: 'siteUnread', words: 'This job’s site could not be checked, so its photos did not go. Try again.' } }
    world.rpcFails.add('job_site_secret_core')
    expect(await send({ ...ASK, files: [photoAsk(PHOTO, NAME)] })).toEqual(unread)
    world.rpcFails.clear()
    delete world.db.rpcs.job_site_secret_core
    expect(await send({ ...ASK, files: [photoAsk(PHOTO, NAME)] })).toEqual(unread)
    expect(world.db.calls).not.toContain('select job_photo_notes')
    expectNothingWritten()
  })

  it('refuses an email tied to no job, to a bid or to a GC project, before the site or a row is read', async () => {
    const noJob = { status: 409, body: { ok: false, error: 'noJob', words: 'Tie the email to the photos’ job first, so they can be read.' } }
    expect(await send({ ...ASK, tie: null, files: [photoAsk(PHOTO, NAME)] })).toEqual(noJob)
    expect(await send({ ...ASK, tie: { jobId: JOB, column: 'bid_id' }, files: [photoAsk(PHOTO, NAME)] })).toEqual(noJob)
    expect(await send({ ...ASK, tie: { jobId: JOB, column: 'project_id' }, files: [photoAsk(PHOTO, NAME)] })).toEqual(noJob)
    expect(world.rpcs.filter((r) => r.name === 'job_site_secret_core')).toEqual([])
    expect(world.db.calls).not.toContain('select job_photo_notes')
    expectNothingWritten()
  })

  it('refuses what is in the bucket when it is not a picture, and a picture neither place handed over', async () => {
    world.objects.set(`job-photo-notes/${JOB}/${PHOTO}.jpg`, new TextEncoder().encode('%PDF-1.4\n%made up\n'))
    expect(await send({ ...ASK, files: [photoAsk(PHOTO, NAME)] })).toEqual({ status: 415, body: { ok: false, error: 'notPicture', words: `${NAME} is not a picture, so it cannot go.` } })
    // Filed by its row, with the bucket copy gone and Drive answering nothing for that id.
    world.objects.clear()
    world.db.tables.job_photo_notes = [note(PHOTO, { drive_file_id: DRIVE_ID })]
    expect(await send({ ...ASK, files: [photoAsk(PHOTO, NAME)] })).toEqual({ status: 500, body: { ok: false, error: 'notRead', words: `Our copy of ${NAME} did not read, so nothing went. Try again.` } })
    expectNothingWritten()
  })

  it('does not ask about the site for an email with no job photo: the check is this source’s alone', async () => {
    const answer = await send(ASK)
    expect(answer).toMatchObject({ status: 200, body: { ok: true } })
    expect(world.rpcs.map((r) => r.name)).not.toContain('job_site_secret_core')
    expect(world.db.calls).not.toContain('select job_photo_notes')
  })

  it('refuses a source it does not know in the words the Job photos window maps, before any line is written', async () => {
    const answer = await send({ ...ASK, files: [{ ...photoAsk(PHOTO, NAME), source: 'jobSnapshot' }] })
    expect(answer).toEqual({ status: 400, body: { ok: false, error: 'badRequest', words: EMAIL_FILES_NOT_TAKEN } })
    // A job photo sent as a link is not one it takes either: a job photo has no link of ours.
    expect((await send({ ...ASK, files: [{ ...photoAsk(PHOTO, NAME), way: 'link' }] })).body.words).toBe(EMAIL_FILES_NOT_TAKEN)
    expectNothingWritten()
  })
})
