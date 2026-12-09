/**
 * One job, one folder (v2.9626): `FolderTree.placeJob` and the first photo's `photoFolderOrWhy`, run over a made-up
 * Drive and made-up rows. Two runs in the same moment each make a folder; the row keeps one, the other goes to
 * Drive's trash, and both runs answer the kept one. Nothing here reaches Drive or a database.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  FOLDER_JUST_MADE_MS,
  FOLDER_WAIT_MS,
  FolderTree,
  folderJustMade,
  folderUrl,
  type JobFolderRow,
} from '../../../supabase/functions/_shared/jobFolders.ts'
import { photoFolderOrWhy } from '../../../supabase/functions/_shared/driveJobFolder.ts'
import { driveSettingsFromRows, type DriveSettings } from '../../../supabase/functions/_shared/whereFilesGo.ts'
import { driveFolderIdFromUrl } from '../../../supabase/functions/_shared/driveUpload.ts'

const FOLDER = 'application/vnd.google-apps.folder'
const ROOT = 'root-folder-0000000000000'
const NOW = Date.parse('2026-12-09T15:00:00Z')

type Node = { id: string; name: string; parent: string | null; createdTime: string; trashed: boolean }

/** A made-up Shared Drive: folders by id, the four calls the tree makes, and what each run made. */
function fakeDrive() {
  const nodes = new Map<string, Node>()
  const made: string[] = []
  let n = 0
  const add = (name: string, parent: string | null, createdMs = NOW - 86_400_000, id?: string): string => {
    n += 1
    const nodeId = id ?? `folder-${String(n).padStart(4, '0')}-abcdefghijklmnop`
    nodes.set(nodeId, { id: nodeId, name, parent, createdTime: new Date(createdMs).toISOString(), trashed: false })
    return nodeId
  }
  add('Jobs', null, NOW - 86_400_000, ROOT)
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
  const fetchFake = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = new URL(String(input))
    const method = init?.method ?? 'GET'
    await Promise.resolve()
    const one = /\/files\/([^/?]+)$/.exec(url.pathname)
    if (!one && method === 'GET') {
      const q = url.searchParams.get('q') ?? ''
      const m = /^name = '(.*)' and '([^']+)' in parents and mimeType = '[^']+' and trashed = false$/.exec(q)
      if (!m) throw new Error(`the made-up Drive does not read this search: ${q}`)
      const name = m[1]!.replace(/\\'/g, "'")
      const files = [...nodes.values()].filter((f) => f.name === name && f.parent === m[2] && !f.trashed)
      return json({ files: files.map((f) => ({ id: f.id, name: f.name, createdTime: f.createdTime })) })
    }
    if (!one && method === 'POST') {
      const body = JSON.parse(String(init?.body)) as { name: string; parents: string[] }
      const id = add(body.name, body.parents[0] ?? null, Date.now())
      made.push(id)
      return json({ id })
    }
    const node = one ? nodes.get(decodeURIComponent(one[1]!)) : undefined
    if (!node) return json({ error: { message: 'File not found' } }, 404)
    if (method === 'PATCH') {
      const body = JSON.parse(String(init?.body ?? '{}')) as { name?: string; trashed?: boolean }
      if (body.name) node.name = body.name
      if (body.trashed) node.trashed = true
      const to = url.searchParams.get('addParents')
      if (to) node.parent = to
      return json({ id: node.id })
    }
    return json({ id: node.id, name: node.name, mimeType: FOLDER, parents: node.parent ? [node.parent] : [], driveId: 'drive-1', capabilities: { canAddChildren: true } })
  }
  const live = (name: string) => [...nodes.values()].filter((f) => f.name === name && !f.trashed)
  const inside = (parent: string) => [...nodes.values()].filter((f) => f.parent === parent && !f.trashed).map((f) => f.name).sort()
  return { nodes, made, add, fetchFake, live, inside }
}

type Row = Record<string, unknown>
/** The service client as the tree takes it, by the tree's own type. */
type Admin = ConstructorParameters<typeof FolderTree>[0]

/** Made-up rows with the filters the tree asks for; an update lands in one step, as a row's own update does. */
function fakeAdmin(tables: Record<string, Row[]>): Admin {
  const from = (name: string) => {
    let patch: Row | null = null
    const where: Array<(r: Row) => boolean> = []
    const run = () => {
      const rows = (tables[name] ?? []).filter((r) => where.every((w) => w(r)))
      if (patch) for (const r of rows) Object.assign(r, patch)
      return rows.map((r) => ({ ...r }))
    }
    const chain = {
      select: () => chain,
      limit: () => chain,
      update: (v: Row) => ((patch = v), chain),
      eq: (c: string, v: unknown) => (where.push((r) => r[c] === v), chain),
      neq: (c: string, v: unknown) => (where.push((r) => r[c] !== v), chain),
      in: (c: string, vs: unknown[]) => (where.push((r) => vs.includes(r[c])), chain),
      ilike: (c: string, pattern: string) => (where.push((r) => String(r[c] ?? '').includes(pattern.replace(/%/g, ''))), chain),
      or: (text: string) => {
        const tests = text.split(',').map((piece) => {
          const [col, op, ...rest] = piece.split('.')
          const value = rest.join('.')
          return (r: Row) => (op === 'is' ? (r[col!] ?? null) === null : String(r[col!] ?? '\u0000') === value)
        })
        where.push((r) => tests.some((t) => t(r)))
        return chain
      },
      maybeSingle: () => Promise.resolve({ data: run()[0] ?? null, error: null }),
      then: (ok: (v: { data: Row[]; error: null }) => unknown) => Promise.resolve({ data: run(), error: null }).then(ok),
    }
    return chain
  }
  return { from } as unknown as Admin
}

const settingsOf = (made: 'upfront' | 'as-needed'): DriveSettings =>
  driveSettingsFromRows(
    [
      { key: 'drive_jobs_root_folder_id', value_text: ROOT },
      { key: 'drive_folders_made', value_text: made },
    ],
    ROOT,
  )

const job = (over: Partial<JobFolderRow> = {}): JobFolderRow => ({
  id: '11111111-1111-4111-8111-111111111111',
  hcp_number: '9001',
  job_name: 'ZZ Made Up Job',
  customer_name: 'ZZ Made Up Customer',
  customer_id: 'c0000000-0000-4000-8000-000000000001',
  job_address: null,
  created_at: '2026-12-01T12:00:00Z',
  bid_id: null,
  google_drive_link: null,
  job_pictures_link: null,
  job_plans_link: null,
  ...over,
})
const JOB_NAME = '9001 · ZZ Made Up Job'
const CUSTOMER_NAME = 'ZZ Made Up Customer'

function bed(made: 'upfront' | 'as-needed' = 'upfront', jobOver: Partial<JobFolderRow> = {}, customerLink: string | null = null) {
  const drive = fakeDrive()
  const tables: Record<string, Row[]> = {
    customers: [{ id: 'c0000000-0000-4000-8000-000000000001', name: CUSTOMER_NAME, google_drive_link: customerLink }],
    jobs_ledger: [{ ...job(jobOver), drive_folder_hold: null, drive_folder_tidied_at: null }],
    bids: [],
    app_settings: [
      { key: 'drive_jobs_root_folder_id', value_text: ROOT },
      { key: 'drive_folders_made', value_text: made },
    ],
  }
  const admin = fakeAdmin(tables)
  const tree = () => new FolderTree(admin, 'token', settingsOf(made), ROOT, 'app@made-up.example')
  const row = () => tables.jobs_ledger![0] as unknown as JobFolderRow
  vi.stubGlobal('fetch', drive.fetchFake)
  return { drive, tables, admin, tree, row }
}

beforeEach(() => {
  vi.useFakeTimers({ now: NOW })
  vi.stubGlobal('Deno', { env: { get: (k: string) => (k === 'DRIVE_JOBS_FOLDER_ID' ? ROOT : k === 'GOOGLE_SERVICE_ACCOUNT_JSON' ? '{"client_email":"app@made-up.example"}' : undefined) } })
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('a folder made a moment ago', () => {
  it('is just made inside the window, by Drive’s own time', () => {
    expect(folderJustMade(new Date(NOW - 2_000).toISOString(), NOW)).toBe(true)
    expect(folderJustMade(new Date(NOW - FOLDER_JUST_MADE_MS).toISOString(), NOW)).toBe(true)
    expect(folderJustMade(new Date(NOW - FOLDER_JUST_MADE_MS - 1).toISOString(), NOW)).toBe(false)
    // A clock a little ahead of this one is still a moment ago; one far ahead is not.
    expect(folderJustMade(new Date(NOW + 3_000).toISOString(), NOW)).toBe(true)
    expect(folderJustMade(new Date(NOW + FOLDER_JUST_MADE_MS + 1).toISOString(), NOW)).toBe(false)
  })
  it('is not just made when the time cannot be read', () => {
    expect(folderJustMade(null, NOW)).toBe(false)
    expect(folderJustMade(undefined, NOW)).toBe(false)
    expect(folderJustMade('not a time', NOW)).toBe(false)
  })
})

describe('one run, as before', () => {
  it('makes the customer’s folder, the job’s folder and the five, and writes the links', async () => {
    const b = bed()
    const placed = await b.tree().placeJob(job())
    expect(placed.hold).toBeNull()
    expect(placed.act).toBe('made')
    expect(placed.folder.source).toBe('made')
    expect(b.drive.live(JOB_NAME)).toHaveLength(1)
    const folderId = b.drive.live(JOB_NAME)[0]!.id
    expect(b.row().google_drive_link).toBe(folderUrl(folderId))
    expect(b.drive.inside(folderId)).toEqual(['Customer Pictures', 'Plans', 'Team only'])
    expect(driveFolderIdFromUrl(b.row().job_pictures_link)).toBe(b.drive.live('Customer Pictures')[0]!.id)
    expect(placed.stamped.sort()).toEqual(['google_drive_link', 'job_pictures_link', 'job_plans_link'])
    expect([...b.drive.nodes.values()].filter((f) => f.trashed)).toHaveLength(0)
  })

  it('takes a folder of the job’s name made long ago, with no wait and nothing new made beside it', async () => {
    const b = bed()
    const customerId = b.drive.add(CUSTOMER_NAME, ROOT)
    const old = b.drive.add(JOB_NAME, customerId, NOW - 3_600_000)
    const placed = await b.tree().placeJob(job())
    expect(placed.folder).toEqual({ url: folderUrl(old), source: 'found' })
    expect(b.row().google_drive_link).toBe(folderUrl(old))
    expect(b.drive.live(JOB_NAME)).toHaveLength(1)
  })

  it('a kept folder is placed as it always was, the row’s links written without a condition', async () => {
    const b = bed()
    const customerId = b.drive.add(CUSTOMER_NAME, ROOT)
    const kept = b.drive.add('An older name', customerId)
    b.row().google_drive_link = folderUrl(kept)
    const placed = await b.tree().placeJob(job({ google_drive_link: folderUrl(kept) }))
    expect(placed.act).toBe('renamed')
    expect(placed.folder.source).toBe('kept')
    expect(b.drive.nodes.get(kept)!.name).toBe(JOB_NAME)
    expect(driveFolderIdFromUrl(b.row().job_pictures_link)).toBeTruthy()
  })
})

describe('two runs in the same moment', () => {
  /** The customer's folder is settled already, so the two runs meet at the job's own folder. */
  const withCustomer = (made: 'upfront' | 'as-needed') => {
    const b = bed(made)
    const customerId = b.drive.add(CUSTOMER_NAME, ROOT)
    b.tables.customers![0]!.google_drive_link = folderUrl(customerId)
    return { ...b, customerId }
  }
  const everMade = (b: ReturnType<typeof bed>, name: string) => [...b.drive.nodes.values()].filter((f) => f.name === name)
  const onlyOwnInTrash = (b: ReturnType<typeof bed>) => {
    for (const f of b.drive.nodes.values()) if (f.trashed) expect(b.drive.made).toContain(f.id)
  }

  for (const made of ['upfront', 'as-needed'] as const) {
    it(`leave the job one folder, the other in the trash (${made})`, async () => {
      const b = withCustomer(made)
      const [one, two] = await Promise.all([b.tree().placeJob(job()), b.tree().placeJob(job())])
      // The race happened: each run made a folder of the job's name.
      expect(everMade(b, JOB_NAME)).toHaveLength(2)
      // One is left, the row names it, and both runs answer it.
      expect(b.drive.live(JOB_NAME)).toHaveLength(1)
      const keptId = b.drive.live(JOB_NAME)[0]!.id
      expect(b.row().google_drive_link).toBe(folderUrl(keptId))
      expect(one.folder.url).toBe(folderUrl(keptId))
      expect(two.folder.url).toBe(folderUrl(keptId))
      expect(one.hold).toBeNull()
      expect(two.hold).toBeNull()
      expect(b.drive.nodes.get(keptId)!.parent).toBe(b.customerId)
      expect([...b.drive.nodes.values()].filter((f) => f.trashed).map((f) => f.name)).toEqual([JOB_NAME])
      onlyOwnInTrash(b)
      if (made === 'upfront') {
        // The pictures folder both runs answer is the one inside the kept folder, the one the row names.
        const picturesId = driveFolderIdFromUrl(b.row().job_pictures_link)!
        expect(b.drive.nodes.get(picturesId)!.parent).toBe(keptId)
        expect(one.pictures.url).toBe(folderUrl(picturesId))
        expect(two.pictures.url).toBe(folderUrl(picturesId))
        expect(b.drive.inside(keptId)).toEqual(['Customer Pictures', 'Plans', 'Team only'])
      }
    })
  }

  it('leave a new customer one folder, and the job one folder under it', async () => {
    const b = bed()
    const [one, two] = await Promise.all([b.tree().placeJob(job()), b.tree().placeJob(job())])
    expect(everMade(b, CUSTOMER_NAME)).toHaveLength(2)
    expect(b.drive.live(CUSTOMER_NAME)).toHaveLength(1)
    const customerId = b.drive.live(CUSTOMER_NAME)[0]!.id
    expect(b.tables.customers![0]!.google_drive_link).toBe(folderUrl(customerId))
    expect(b.drive.live(JOB_NAME)).toHaveLength(1)
    const keptId = b.drive.live(JOB_NAME)[0]!.id
    expect(b.drive.nodes.get(keptId)!.parent).toBe(customerId)
    expect(b.row().google_drive_link).toBe(folderUrl(keptId))
    expect(one.folder.url).toBe(folderUrl(keptId))
    expect(two.folder.url).toBe(folderUrl(keptId))
    onlyOwnInTrash(b)
  })

  it('two first photos land in one pictures folder, inside the folder the job keeps', async () => {
    const b = withCustomer('upfront')
    const ref = { jobs_ledger_id: job().id }
    const [one, two] = await Promise.all([photoFolderOrWhy(b.admin, 'token', ref), photoFolderOrWhy(b.admin, 'token', ref)])
    expect(everMade(b, JOB_NAME)).toHaveLength(2)
    expect(b.drive.live(JOB_NAME)).toHaveLength(1)
    const keptId = b.drive.live(JOB_NAME)[0]!.id
    const picturesId = driveFolderIdFromUrl(b.row().job_pictures_link)!
    expect(b.drive.nodes.get(picturesId)!.parent).toBe(keptId)
    expect(one).toEqual({ id: picturesId })
    expect(two).toEqual({ id: picturesId })
  })

  it('two first photos on a job whose folders are made as needed share one pictures folder', async () => {
    const b = bed('as-needed')
    const customerId = b.drive.add(CUSTOMER_NAME, ROOT)
    const kept = b.drive.add(JOB_NAME, customerId)
    b.tables.customers![0]!.google_drive_link = folderUrl(customerId)
    b.row().google_drive_link = folderUrl(kept)
    const ref = { jobs_ledger_id: job().id }
    const [one, two] = await Promise.all([photoFolderOrWhy(b.admin, 'token', ref), photoFolderOrWhy(b.admin, 'token', ref)])
    expect(b.drive.live('Customer Pictures')).toHaveLength(1)
    const picturesId = b.drive.live('Customer Pictures')[0]!.id
    expect(driveFolderIdFromUrl(b.row().job_pictures_link)).toBe(picturesId)
    expect(one).toEqual({ id: picturesId })
    expect(two).toEqual({ id: picturesId })
    for (const f of b.drive.nodes.values()) if (f.trashed) expect(b.drive.made).toContain(f.id)
  })
})

describe('a run that finds a folder another run is still filling', () => {
  it('waits for that run’s row, then answers the folder it wrote', async () => {
    const b = bed()
    const customerId = b.drive.add(CUSTOMER_NAME, ROOT)
    b.tables.customers![0]!.google_drive_link = folderUrl(customerId)
    const filling = b.drive.add(JOB_NAME, customerId, NOW - 1_000)
    const pictures = b.drive.add('Customer Pictures', filling, NOW - 500)
    const run = b.tree().placeJob(job())
    await vi.advanceTimersByTimeAsync(600)
    // Nothing is written and nothing made while it waits.
    expect(b.row().google_drive_link).toBeNull()
    expect(b.drive.made).toHaveLength(0)
    // The first run finishes: its links land on the row.
    Object.assign(b.row(), { google_drive_link: folderUrl(filling), job_pictures_link: folderUrl(pictures), job_plans_link: folderUrl(b.drive.add('Plans', filling)) })
    await vi.advanceTimersByTimeAsync(600)
    const placed = await run
    expect(placed.folder).toEqual({ url: folderUrl(filling), source: 'kept' })
    expect(placed.pictures.url).toBe(folderUrl(pictures))
    expect(b.drive.live(JOB_NAME)).toHaveLength(1)
    expect(b.drive.live('Customer Pictures')).toHaveLength(1)
  })

  it('takes the folder itself when no row comes in time', async () => {
    const b = bed()
    const customerId = b.drive.add(CUSTOMER_NAME, ROOT)
    b.tables.customers![0]!.google_drive_link = folderUrl(customerId)
    const left = b.drive.add(JOB_NAME, customerId, NOW - 1_000)
    const run = b.tree().placeJob(job())
    await vi.advanceTimersByTimeAsync(FOLDER_WAIT_MS + 500)
    const placed = await run
    expect(placed.folder).toEqual({ url: folderUrl(left), source: 'found' })
    expect(b.row().google_drive_link).toBe(folderUrl(left))
    expect(b.drive.live(JOB_NAME)).toHaveLength(1)
  })
})

describe('what never goes to the trash', () => {
  it('a folder the run found by name stays when another run’s folder is kept', async () => {
    const b = bed()
    const customerId = b.drive.add(CUSTOMER_NAME, ROOT)
    b.tables.customers![0]!.google_drive_link = folderUrl(customerId)
    const found = b.drive.add(JOB_NAME, customerId, NOW - 3_600_000)
    const theirs = b.drive.add('Another folder', customerId, NOW - 3_600_000)
    // The row is read with no folder; another run writes one before this run does.
    const run = b.tree().placeJob(job())
    b.row().google_drive_link = folderUrl(theirs)
    const placed = await run
    expect(driveFolderIdFromUrl(b.row().google_drive_link)).toBe(theirs)
    expect(placed.folder.url).toBe(folderUrl(theirs))
    expect(b.drive.nodes.get(found)!.trashed).toBe(false)
    expect([...b.drive.nodes.values()].filter((f) => f.trashed)).toHaveLength(0)
  })

  it('a customer’s folder found by name stays, and the customer keeps the one its row names', async () => {
    const b = bed()
    const byName = b.drive.add(CUSTOMER_NAME, ROOT)
    const theirs = b.drive.add('ZZ Made Up Customer kept', ROOT)
    const run = b.tree().placeJob(job())
    b.tables.customers![0]!.google_drive_link = folderUrl(theirs)
    const placed = await run
    expect(placed.hold).toBeNull()
    expect(b.drive.nodes.get(byName)!.trashed).toBe(false)
    expect(b.tables.customers![0]!.google_drive_link).toBe(folderUrl(theirs))
    expect(b.drive.nodes.get(driveFolderIdFromUrl(b.row().google_drive_link)!)!.parent).toBe(theirs)
  })
})
