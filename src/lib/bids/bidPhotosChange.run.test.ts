/**
 * bid-photos' own handler, run here (punch list #306, PR 4): `rename`, `remove` and `restore`, with Drive stood in for
 * at `fetch`. The function's `index.ts` runs whole, and so does every Drive helper it calls (the token exchange, the
 * folder read, the file reads, the PATCH). The database is the fake from `src/test/edgeFakeDb.ts`, which does not
 * model row policies, so the bid's own gate is not proved here. Nothing leaves this machine. Every name is made up.
 */
import { generateKeyPairSync } from 'node:crypto'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeClient, makeFakeDb, type FakeDb } from '../../test/edgeFakeDb'

type Handler = (req: Request) => Promise<Response>
const box: { handler: Handler | null; db: FakeDb } = { handler: null, db: makeFakeDb() }

const SESSIONS: Record<string, string> = { 'tok-ora': 'u-ora', 'tok-pell': 'u-pell', 'tok-office': 'u-office', 'tok-trainee': 'u-trainee', 'tok-twin': 'u-twin' }

vi.mock('https://deno.land/std@0.168.0/http/server.ts', () => ({ serve: (h: Handler) => void (box.handler = h) }))
vi.mock('https://esm.sh/@supabase/supabase-js@2', () => ({
  createClient: (_url: string, _key: string, opts?: { global?: { headers?: { Authorization?: string } } }) =>
    fakeClient(box.db, SESSIONS, () => (opts?.global?.headers?.Authorization ?? '').replace(/^Bearer /, '') || null),
}))

// A Deno file: loaded by path at run time, so the app's typecheck does not follow it into Deno's globals.
const FUNCTION_FILE = '../../../supabase/functions/bid-photos/index.ts'

const BID = '00000000-0000-0000-0000-00000306b001'
const OTHER_BID = '00000000-0000-0000-0000-00000306b002'
const P_ORA = '00000000-0000-0000-0000-0000030600a1'
const P_PELL = '00000000-0000-0000-0000-0000030600a2'
const P_WAITING = '00000000-0000-0000-0000-0000030600a3'
const P_ELSEWHERE = '00000000-0000-0000-0000-0000030600a4'
const P_ADOPTED = '00000000-0000-0000-0000-0000030600a5'

const PROJECT = 'ProjectFolder0000000000000001'
const TEAM = 'TeamOnlyFolder000000000000001'
const PHOTOS = 'PhotosFolder00000000000000001'
const F_ORA = 'DriveFileOra00000000000000001'
const F_PELL = 'DriveFilePell0000000000000001'
const F_ADOPTED = 'DriveFileAdopted0000000000001'
const FOLDER_MIME = 'application/vnd.google-apps.folder'
const DRIVE = 'https://www.googleapis.com/drive/v3'
const TOKEN_URL = 'https://oauth2.googleapis.com/token'

interface DriveFile {
  name: string
  mimeType: string
  parents: string[]
  trashed: boolean
}

/** The fake Drive: its files, what it refuses to change, and every request it was sent. */
const drive: { files: Map<string, DriveFile>; refuse: Map<string, { status: number; message: string }>; calls: Array<{ method: string; url: string; body: unknown }> } = {
  files: new Map(),
  refuse: new Map(),
  calls: [],
}

/** One clause of a Drive `q`, as a test over a file. A clause this fake does not know throws, so a new query is seen. */
function clause(text: string): (id: string, f: DriveFile) => boolean {
  let m = /^'([^']+)' in parents$/.exec(text)
  if (m) return (_id, f) => f.parents.includes(m![1]!)
  m = /^name = '(.*)'$/.exec(text)
  if (m) return (_id, f) => f.name === m![1]!.replace(/\\'/g, "'")
  m = /^mimeType (=|!=|contains) '([^']+)'$/.exec(text)
  if (m) {
    const [, op, want] = m
    return (_id, f) => (op === '=' ? f.mimeType === want : op === '!=' ? f.mimeType !== want : f.mimeType.includes(want!))
  }
  m = /^trashed = (true|false)$/.exec(text)
  if (m) return (_id, f) => f.trashed === (m![1] === 'true')
  throw new Error(`The fake Drive does not know this clause: ${text}`)
}

function answer(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

async function fakeDrive(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = String(input)
  const method = init?.method ?? 'GET'
  drive.calls.push({ method, url, body: typeof init?.body === 'string' ? JSON.parse(init.body) : null })
  if (url === TOKEN_URL) return answer({ access_token: 'drive-token' })
  if (!url.startsWith(`${DRIVE}/files`)) throw new Error(`A request left for somewhere the fake does not stand in for: ${url}`)
  const at = new URL(url)
  const id = decodeURIComponent(at.pathname.slice('/drive/v3/files'.length).replace(/^\//, ''))
  if (!id) {
    const tests = (at.searchParams.get('q') ?? '').split(' and ').map(clause)
    const files = [...drive.files].filter(([fid, f]) => tests.every((t) => t(fid, f))).map(([fid, f]) => ({ id: fid, name: f.name, mimeType: f.mimeType }))
    return answer({ files })
  }
  const file = drive.files.get(id)
  if (!file) return answer({ error: { code: 404, message: `File not found: ${id}.` } }, 404)
  if (method === 'PATCH') {
    const no = drive.refuse.get(id)
    if (no) return answer({ error: { code: no.status, message: no.message } }, no.status)
    Object.assign(file, JSON.parse(String(init?.body)) as Partial<DriveFile>)
    return answer({ id })
  }
  return answer({ id, ...file, driveId: 'SharedDrive0000001', capabilities: { canAddChildren: true }, thumbnailLink: null })
}

const patches = () => drive.calls.filter((c) => c.method === 'PATCH')

async function ask(token: string, body: Record<string, unknown>): Promise<{ status: number; body: Record<string, unknown> }> {
  const res = await box.handler!(
    new Request('http://127.0.0.1:9/functions/v1/bid-photos', { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  )
  return { status: res.status, body: (await res.json()) as Record<string, unknown> }
}

const row = (id: string) => box.db.tables.bid_photos!.find((r) => r.id === id)!

beforeAll(async () => {
  // A key made here and thrown away, so the function's own token exchange signs for real.
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } })
  const env: Record<string, string> = {
    SUPABASE_URL: 'http://127.0.0.1:9',
    SUPABASE_ANON_KEY: 'anon-key',
    SUPABASE_SERVICE_ROLE_KEY: 'service-key',
    GOOGLE_SERVICE_ACCOUNT_JSON: JSON.stringify({ client_email: 'app@example.iam.gserviceaccount.com', private_key: privateKey, token_uri: TOKEN_URL }),
  }
  ;(globalThis as unknown as { Deno: unknown }).Deno = { env: { get: (k: string) => env[k] } }
  vi.stubGlobal('fetch', fakeDrive)
  await import(/* @vite-ignore */ FUNCTION_FILE)
})
afterAll(() => {
  vi.unstubAllGlobals()
})

beforeEach(() => {
  box.db = makeFakeDb()
  box.db.tables.users = [
    { id: 'u-ora', role: 'estimator', read_only: false, is_digital_twin: false, archived_at: null },
    { id: 'u-pell', role: 'estimator', read_only: false, is_digital_twin: false, archived_at: null },
    { id: 'u-office', role: 'assistant', read_only: false, is_digital_twin: false, archived_at: null },
    { id: 'u-trainee', role: 'assistant', read_only: true, is_digital_twin: false, archived_at: null },
    { id: 'u-twin', role: 'estimator', read_only: false, is_digital_twin: true, archived_at: null },
  ]
  box.db.tables.bids = [
    { id: BID, bid_number: 'B-306', project_name: 'Quarry Road Storage Bunker', address: null, created_at: '2026-11-01T15:00:00Z', customer_id: null, drive_link: `https://drive.google.com/drive/folders/${PROJECT}` },
    { id: OTHER_BID, bid_number: 'B-307', project_name: 'Alder Lane Pump House', address: null, created_at: '2026-11-02T15:00:00Z', customer_id: null, drive_link: null },
  ]
  box.db.tables.app_settings = []
  box.db.tables.bid_photos = [
    { id: P_ORA, bid_id: BID, name: 'North wall', by_user_id: 'u-ora', drive_file_id: F_ORA, removed_at: null, removed_by: null },
    { id: P_PELL, bid_id: BID, name: 'Meter', by_user_id: 'u-pell', drive_file_id: F_PELL, removed_at: null, removed_by: null },
    { id: P_WAITING, bid_id: BID, name: 'Still waiting', by_user_id: 'u-ora', drive_file_id: null, removed_at: null, removed_by: null },
    { id: P_ELSEWHERE, bid_id: OTHER_BID, name: 'Pump', by_user_id: 'u-ora', drive_file_id: null, removed_at: null, removed_by: null },
    { id: P_ADOPTED, bid_id: BID, name: 'Found in the folder', by_user_id: null, drive_file_id: F_ADOPTED, removed_at: null, removed_by: null },
  ]
  drive.files = new Map<string, DriveFile>([
    [PROJECT, { name: 'B-306 Quarry Road Storage Bunker', mimeType: FOLDER_MIME, parents: ['JobsRoot'], trashed: false }],
    [TEAM, { name: 'Team only', mimeType: FOLDER_MIME, parents: [PROJECT], trashed: false }],
    [PHOTOS, { name: 'Photos', mimeType: FOLDER_MIME, parents: [TEAM], trashed: false }],
    [F_ORA, { name: 'North wall.jpg', mimeType: 'image/jpeg', parents: [PHOTOS], trashed: false }],
    [F_PELL, { name: 'Meter.jpg', mimeType: 'image/jpeg', parents: [PHOTOS], trashed: false }],
    [F_ADOPTED, { name: 'Found in the folder.png', mimeType: 'image/png', parents: [PHOTOS], trashed: false }],
  ])
  drive.refuse = new Map()
  drive.calls = []
})

describe('bid-photos, the handler itself: who is let in', () => {
  it('refuses a write to a training account and to a twin before Drive is asked anything', async () => {
    const trainee = await ask('tok-trainee', { action: 'remove', bid_id: BID, photo_ids: [P_ORA] })
    expect(trainee).toEqual({ status: 403, body: { error: 'A training account cannot change a bid’s photos.' } })
    const twin = await ask('tok-twin', { action: 'rename', bid_id: BID, photo_id: P_ORA, name: 'Other' })
    expect(twin).toEqual({ status: 403, body: { error: 'A digital twin cannot change a bid’s photos.' } })
    expect(drive.calls).toEqual([])
    expect(box.db.writes).toEqual([])
  })

  it('answers 401 with no sign-in and 400 to an ask it does not take', async () => {
    expect((await ask('tok-nobody', { action: 'remove', bid_id: BID, photo_ids: [P_ORA] })).status).toBe(401)
    expect((await ask('tok-ora', { action: 'remove', bid_id: BID, photo_ids: [] })).status).toBe(400)
    expect((await ask('tok-ora', { action: 'delete', bid_id: BID, photo_ids: [P_ORA] })).status).toBe(400)
    expect(drive.calls).toEqual([])
  })
})

describe('bid-photos, the handler itself: rename', () => {
  it('renames the Drive file with the picture’s own ending and keeps the name Drive kept', async () => {
    const res = await ask('tok-ora', { action: 'rename', bid_id: BID, photo_id: P_ORA, name: 'South wall.png' })
    expect(res).toEqual({ status: 200, body: { photo: { id: P_ORA, name: 'South wall' } } })
    expect(patches()).toEqual([{ method: 'PATCH', url: `${DRIVE}/files/${F_ORA}?supportsAllDrives=true&fields=id`, body: { name: 'South wall.jpg' } }])
    expect(drive.files.get(F_ORA)!.name).toBe('South wall.jpg')
    expect(row(P_ORA).name).toBe('South wall')
  })

  it('takes the next (2) when the folder already holds the name', async () => {
    const res = await ask('tok-ora', { action: 'rename', bid_id: BID, photo_id: P_ORA, name: 'Meter' })
    expect(res.body).toEqual({ photo: { id: P_ORA, name: 'Meter (2)' } })
    expect(drive.files.get(F_ORA)!.name).toBe('Meter (2).jpg')
  })

  it('refuses someone who did not add the photo, and lets the office', async () => {
    const pell = await ask('tok-pell', { action: 'rename', bid_id: BID, photo_id: P_ORA, name: 'Mine now' })
    expect(pell).toEqual({ status: 403, body: { error: 'Only the person who added this photo, or the office, can change it.' } })
    expect(patches()).toEqual([])
    expect(row(P_ORA).name).toBe('North wall')
    const office = await ask('tok-office', { action: 'rename', bid_id: BID, photo_id: P_ADOPTED, name: 'Gas riser' })
    expect(office.body).toEqual({ photo: { id: P_ADOPTED, name: 'Gas riser' } })
    expect(drive.files.get(F_ADOPTED)!.name).toBe('Gas riser.png')
  })

  it('renames a photo still waiting in the app on its row alone', async () => {
    const res = await ask('tok-ora', { action: 'rename', bid_id: BID, photo_id: P_WAITING, name: 'Roof drain' })
    expect(res).toEqual({ status: 200, body: { photo: { id: P_WAITING, name: 'Roof drain' } } })
    expect(patches()).toEqual([])
    expect(row(P_WAITING).name).toBe('Roof drain')
  })

  it('hands back Drive’s own words when Drive refuses, and leaves the row', async () => {
    drive.refuse.set(F_ORA, { status: 403, message: 'The user does not have sufficient permissions for this file.' })
    const res = await ask('tok-ora', { action: 'rename', bid_id: BID, photo_id: P_ORA, name: 'South wall' })
    expect(res).toEqual({ status: 502, body: { error: 'The photo was not renamed. Drive refused (403): The user does not have sufficient permissions for this file.' } })
    expect(row(P_ORA).name).toBe('North wall')
  })

  it('does not rename a file that has left the bid’s photo folder, or a photo of another bid', async () => {
    drive.files.get(F_ORA)!.parents = ['SomewhereElse']
    expect((await ask('tok-ora', { action: 'rename', bid_id: BID, photo_id: P_ORA, name: 'South wall' })).status).toBe(404)
    expect((await ask('tok-ora', { action: 'rename', bid_id: BID, photo_id: P_ELSEWHERE, name: 'South wall' })).status).toBe(404)
    expect(patches()).toEqual([])
  })
})

describe('bid-photos, the handler itself: remove and restore', () => {
  it('sends what it may to Drive’s trash, stamps the row, and names what it held', async () => {
    const res = await ask('tok-ora', { action: 'remove', bid_id: BID, photo_ids: [P_ORA, P_PELL, P_ELSEWHERE, P_WAITING] })
    expect(res.status).toBe(200)
    expect(res.body).toEqual({
      done: [P_ORA, P_WAITING],
      held: [
        { id: P_PELL, why: 'Only the person who added this photo, or the office, can change it.' },
        { id: P_ELSEWHERE, why: 'That photo is not on this bid.' },
      ],
    })
    // One PATCH, to the one filed photo that went. A trash, never a delete.
    expect(patches()).toEqual([{ method: 'PATCH', url: `${DRIVE}/files/${F_ORA}?supportsAllDrives=true&fields=id`, body: { trashed: true } }])
    expect(drive.calls.some((c) => c.method === 'DELETE')).toBe(false)
    expect(drive.files.get(F_ORA)!.trashed).toBe(true)
    expect(drive.files.get(F_PELL)!.trashed).toBe(false)
    expect(row(P_ORA).removed_by).toBe('u-ora')
    expect(typeof row(P_ORA).removed_at).toBe('string')
    expect(typeof row(P_WAITING).removed_at).toBe('string')
    expect(row(P_PELL).removed_at).toBeNull()
    expect(row(P_ELSEWHERE).removed_at).toBeNull()
  })

  it('lets the office remove anyone’s photo, and one nobody added', async () => {
    const res = await ask('tok-office', { action: 'remove', bid_id: BID, photo_ids: [P_PELL, P_ADOPTED] })
    expect(res.body).toEqual({ done: [P_PELL, P_ADOPTED], held: [] })
    expect(drive.files.get(F_PELL)!.trashed).toBe(true)
    expect(drive.files.get(F_ADOPTED)!.trashed).toBe(true)
  })

  it('holds a photo Drive will not trash with Drive’s words, leaves its row, and still removes the rest', async () => {
    drive.refuse.set(F_PELL, { status: 403, message: 'The user does not have sufficient permissions for this file.' })
    const res = await ask('tok-office', { action: 'remove', bid_id: BID, photo_ids: [P_PELL, P_ORA] })
    expect(res.body).toEqual({ done: [P_ORA], held: [{ id: P_PELL, why: 'Drive refused (403): The user does not have sufficient permissions for this file.' }] })
    expect(row(P_PELL).removed_at).toBeNull()
    expect(typeof row(P_ORA).removed_at).toBe('string')
  })

  it('never touches a file that has left the bid’s own photo folder', async () => {
    drive.files.get(F_ORA)!.parents = ['SomewhereElse']
    const res = await ask('tok-ora', { action: 'remove', bid_id: BID, photo_ids: [P_ORA] })
    expect(res.body).toEqual({ done: [], held: [{ id: P_ORA, why: 'It is no longer in the bid’s photo folder. Change it in Drive.' }] })
    expect(patches()).toEqual([])
    expect(row(P_ORA).removed_at).toBeNull()
  })

  it('removes the row of a photo Drive no longer holds, with nothing to trash', async () => {
    drive.files.delete(F_ORA)
    const res = await ask('tok-ora', { action: 'remove', bid_id: BID, photo_ids: [P_ORA] })
    expect(res.body).toEqual({ done: [P_ORA], held: [] })
    expect(patches()).toEqual([])
    expect(typeof row(P_ORA).removed_at).toBe('string')
  })

  it('holds a remove of one already removed, and a restore of one that is not', async () => {
    row(P_ORA).removed_at = '2026-11-20T12:00:00Z'
    expect((await ask('tok-ora', { action: 'remove', bid_id: BID, photo_ids: [P_ORA] })).body).toEqual({ done: [], held: [{ id: P_ORA, why: 'It is already removed.' }] })
    expect((await ask('tok-ora', { action: 'restore', bid_id: BID, photo_ids: [P_WAITING] })).body).toEqual({ done: [], held: [{ id: P_WAITING, why: 'It is not removed.' }] })
    expect(patches()).toEqual([])
  })

  it('restores: the file out of Drive’s trash and the stamp lifted', async () => {
    await ask('tok-ora', { action: 'remove', bid_id: BID, photo_ids: [P_ORA, P_WAITING] })
    drive.calls = []
    const res = await ask('tok-ora', { action: 'restore', bid_id: BID, photo_ids: [P_ORA, P_WAITING] })
    expect(res.body).toEqual({ done: [P_ORA, P_WAITING], held: [] })
    expect(patches()).toEqual([{ method: 'PATCH', url: `${DRIVE}/files/${F_ORA}?supportsAllDrives=true&fields=id`, body: { trashed: false } }])
    expect(drive.files.get(F_ORA)!.trashed).toBe(false)
    expect(row(P_ORA).removed_at).toBeNull()
    expect(row(P_ORA).removed_by).toBeNull()
    expect(row(P_WAITING).removed_at).toBeNull()
  })

  it('holds a restore of a photo Drive has emptied from its trash, and keeps the row removed', async () => {
    await ask('tok-ora', { action: 'remove', bid_id: BID, photo_ids: [P_ORA] })
    drive.files.delete(F_ORA)
    const res = await ask('tok-ora', { action: 'restore', bid_id: BID, photo_ids: [P_ORA] })
    expect(res.body).toEqual({ done: [], held: [{ id: P_ORA, why: 'Drive no longer has this photo.' }] })
    expect(typeof row(P_ORA).removed_at).toBe('string')
  })

  it('stamps the row without a second PATCH when the file is already in the trash', async () => {
    drive.files.get(F_ORA)!.trashed = true
    const res = await ask('tok-ora', { action: 'remove', bid_id: BID, photo_ids: [P_ORA] })
    expect(res.body).toEqual({ done: [P_ORA], held: [] })
    expect(patches()).toEqual([])
  })
})
