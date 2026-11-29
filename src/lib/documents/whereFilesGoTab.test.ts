import { describe, expect, it } from 'vitest'
import { plainWordsFailures } from '../plainWords'
import { planDriveFolderBackfill } from '../jobs/jobDriveFolders'
import { bidFolderName, folderName } from './folderName'
import {
  addPiece,
  APPLIES_FROM_NOW_WORDS,
  bidFolderFacts,
  canSetWhereFilesGo,
  checkPastedWords,
  EVERY_PASTED_OK_WORDS,
  exampleJob,
  FIXED_NAMES_WORDS,
  folderCheckFromAnswer,
  FOLDERS_MADE_WORDS,
  heldJobs,
  heldLineWords,
  JOB_HAS_NO_FOLDER_WORDS,
  jobFolderFacts,
  LOOKING_UP_WORDS,
  jobLabel,
  makeFoldersWords,
  NO_ROOT_YET_WORDS,
  pastedFolderJobs,
  pickerQuery,
  removePiece,
  ROOT_FROM_ENV_WORDS,
  rootCardWords,
  samePattern,
  tidyDoneWords,
  tidyNextOffset,
  tidyProgressWords,
  tidySweepFromAnswer,
  tidyTotals,
  tidyWords,
  trayPieces,
  treeHeldLineWords,
  UNDER_CUSTOMER_WORDS,
  whereFilesGoFromAnswer,
  type WhereFilesGoJob,
  peopleCardWords,
  PEOPLE_FOLDER_IN_JOBS_DRIVE_WORDS,
  NO_PEOPLE_FOLDER_YET_WORDS,
} from './whereFilesGoTab'

const folder = { id: '1AAAAAAAAAAAAAAAAAAAAAAAAAAA', name: 'Jobs', path: ['PipeTooling Jobs'], owner: null, drive: 'PipeTooling Jobs', folders: 118 }
const answer = {
  success: true,
  app_email: 'drive-intake@example.iam.gserviceaccount.com',
  root: { id: folder.id, url: `https://drive.google.com/drive/folders/${folder.id}`, from: 'env', ok: true, words: 'The app can write here.', folder },
  job_pattern: ['number', 'name'],
  bid_pattern: ['project'],
  folders_made: 'upfront',
  pieces: { job: ['number', 'name', 'customer', 'address', 'year'], bid: ['project', 'number', 'customer', 'address', 'year'] },
}

const job = (over: Partial<WhereFilesGoJob>): WhereFilesGoJob => ({
  id: '1a2b3c4d-0000-4000-8000-000000009003',
  hcp_number: '9003',
  job_name: 'Oak Hollow Bldg C',
  customer_name: 'Oak Hollow HOA',
  job_address: '14 Oak Hollow Dr',
  created_at: '2026-03-04T15:00:00Z',
  google_drive_link: null,
  job_pictures_link: null,
  job_plans_link: null,
  ...over,
})

describe('the settings answer', () => {
  it('reads the root, the patterns and the choice, and falls back on what is missing', () => {
    const s = whereFilesGoFromAnswer(answer)
    expect(s.appEmail).toBe('drive-intake@example.iam.gserviceaccount.com')
    expect(s.root).toMatchObject({ id: folder.id, from: 'env', ok: true, words: 'The app can write here.' })
    expect(s.root?.folder).toEqual(folder)
    expect(s.jobPattern).toEqual(['number', 'name'])
    expect(s.bidPattern).toEqual(['project'])
    expect(s.foldersMade).toBe('upfront')
    expect(whereFilesGoFromAnswer({ ...answer, root: null, job_pattern: ['year', 'name'], folders_made: 'as-needed' })).toMatchObject({ root: null, jobPattern: ['year', 'name'], foldersMade: 'as-needed' })
    expect(whereFilesGoFromAnswer(null)).toMatchObject({ appEmail: '', root: null, jobPattern: ['number', 'name'], bidPattern: ['project'], foldersMade: 'upfront' })
    expect(whereFilesGoFromAnswer({ job_pattern: ['color'] }).jobPattern).toEqual(['number', 'name'])
  })

  it('reads a check’s answer', () => {
    expect(folderCheckFromAnswer({ success: true, ok: false, words: 'The app cannot open this folder. Drive answered 404. Share it with robot@example.com as an editor.', app_email: 'robot@example.com', url: null, folder: null })).toEqual({
      ok: false,
      words: 'The app cannot open this folder. Drive answered 404. Share it with robot@example.com as an editor.',
      appEmail: 'robot@example.com',
      url: null,
      folder: null,
    })
    expect(folderCheckFromAnswer(undefined)).toMatchObject({ ok: false, words: '' })
  })
})

describe('the root card', () => {
  it('names the folder, its path from the top, its Shared Drive and the folders inside, and says when the functions set it', () => {
    const w = rootCardWords(whereFilesGoFromAnswer(answer).root)
    expect(w).toEqual({ name: 'Jobs', path: 'PipeTooling Jobs › Jobs', owner: 'In the Shared Drive PipeTooling Jobs.', count: '118 job folders inside.', from: ROOT_FROM_ENV_WORDS })
  })

  it('names an owner in a My Drive, one folder, a root with no facts and no root at all', () => {
    const mine = { ...folder, path: [], owner: 'Dana Office', drive: null, folders: 1 }
    expect(rootCardWords({ id: folder.id, url: '', from: 'setting', ok: true, words: '', folder: mine })).toEqual({ name: 'Jobs', path: null, owner: 'Owned by Dana Office.', count: '1 job folder inside.', from: null })
    expect(rootCardWords({ id: folder.id, url: '', from: 'setting', ok: false, words: 'x', folder: null })).toEqual({ name: 'The jobs root', path: null, owner: null, count: null, from: null })
    expect(rootCardWords(null)).toEqual({ name: 'The jobs root', path: null, owner: null, count: null, from: NO_ROOT_YET_WORDS })
  })
})

describe('the People card (the People → Paperwork spike)', () => {
  it('reads the folder from the answer, names its drive, and warns when it shares the jobs root’s drive', () => {
    const folder = { id: 'P1', name: 'People', path: ['PipeTooling People'], owner: null, drive: 'PipeTooling People', folders: 2 }
    const rootFolder = { id: 'R1', name: 'Jobs', path: ['PipeTooling Jobs'], owner: null, drive: 'PipeTooling Jobs', folders: 40 }
    const read = whereFilesGoFromAnswer({ app_email: 'a@b', root: { id: 'R1', url: 'u', from: 'setting', ok: true, words: 'ok', folder: rootFolder }, people: { id: 'P1', url: 'u2', ok: true, words: 'ok', folder } })
    expect(read.people).toMatchObject({ id: 'P1', ok: true })
    const own = peopleCardWords(read.people, read.root)
    expect(own).toMatchObject({ name: 'People', path: 'PipeTooling People › People', owner: 'In the Shared Drive PipeTooling People.', warning: null })
    const shared = peopleCardWords({ ...read.people!, folder: { ...folder, drive: 'PipeTooling Jobs' } }, read.root)
    expect(shared.warning).toBe(PEOPLE_FOLDER_IN_JOBS_DRIVE_WORDS)
    expect(peopleCardWords(null, read.root)).toMatchObject({ name: 'The People folder', from: NO_PEOPLE_FOLDER_YET_WORDS, warning: null })
    expect(whereFilesGoFromAnswer({}).people).toBeNull()
  })
})

describe('the live example', () => {
  it('reads the job as the function does, the year in the app’s calendar', () => {
    const facts = jobFolderFacts(job({}))
    expect(facts).toEqual({ id: '1a2b3c4d-0000-4000-8000-000000009003', number: '9003', name: 'Oak Hollow Bldg C', customer: 'Oak Hollow HOA', address: '14 Oak Hollow Dr', year: '2026' })
    expect(folderName(['number', 'name'], facts)).toBe('9003 · Oak Hollow Bldg C')
    expect(folderName(['year', 'customer'], facts)).toBe('2026 · Oak Hollow HOA')
    // New Year's Eve in Chicago is still the old year, though UTC has turned.
    expect(jobFolderFacts(job({ created_at: '2027-01-01T03:00:00Z' })).year).toBe('2026')
  })

  it('reads a bid the same way', () => {
    const facts = bidFolderFacts({ id: 'b1', project_name: 'Oak Hollow Bldg C', bid_number: '482', customer_name: 'Oak Hollow HOA', address: null, created_at: '2026-02-01T12:00:00Z' })
    expect(bidFolderName(['project'], facts)).toBe('Oak Hollow Bldg C')
    expect(bidFolderName(['number', 'project', 'address', 'year'], facts)).toBe('482 · Oak Hollow Bldg C · 2026')
  })

  it('picks the first job with a number and a name, then one with either, then none', () => {
    const noName = job({ id: 'a', job_name: null })
    const whole = job({ id: 'b' })
    expect(exampleJob([noName, whole])?.id).toBe('b')
    expect(exampleJob([noName])?.id).toBe('a')
    expect(exampleJob([job({ id: 'c', hcp_number: '', job_name: ' ' })])).toBeNull()
    expect(exampleJob([])).toBeNull()
  })

  it('labels a job for the lists under the cards', () => {
    expect(jobLabel(job({}))).toBe('9003 · Oak Hollow Bldg C')
    expect(jobLabel(job({ job_name: null }))).toBe('9003 · Oak Hollow HOA')
    expect(jobLabel(job({ hcp_number: null, job_name: null, customer_name: null }))).toBe('job 1a2b3c4d')
  })
})

describe('editing a pattern', () => {
  it('adds a piece at the end once, removes a piece but never the last, and offers the rest in the tray', () => {
    expect(addPiece(['number', 'name'], 'customer')).toEqual(['number', 'name', 'customer'])
    expect(addPiece(['number', 'name'], 'name')).toEqual(['number', 'name'])
    expect(removePiece(['number', 'name'], 'number')).toEqual(['name'])
    expect(removePiece(['name'], 'name')).toEqual(['name'])
    expect(trayPieces(['number', 'name'], ['number', 'name', 'customer', 'address', 'year'])).toEqual(['customer', 'address', 'year'])
    expect(samePattern(['a', 'b'], ['a', 'b'])).toBe(true)
    expect(samePattern(['a', 'b'], ['b', 'a'])).toBe(false)
  })
})

describe('the presses under the cards', () => {
  it('counts the jobs without a folder in the mock-up’s words, holding a link that is not a folder', () => {
    const jobs = [job({ id: 'a' }), job({ id: 'b' }), job({ id: 'c', google_drive_link: 'https://example.com/not-drive' }), job({ id: 'd', google_drive_link: 'https://drive.google.com/drive/folders/1AAAAAAAAAAAAAAAAAAAAAAAAAAA' })]
    const plan = planDriveFolderBackfill(jobs, makeFoldersWords)
    expect(plan.ready.map((j) => j.id)).toEqual(['a', 'b'])
    expect(plan.held.map((h) => h.job.id)).toEqual(['c'])
    expect(plan.words.button).toBe('Make the folders for 2 jobs without one · 1 has a link that is not a folder ▸')
    expect(makeFoldersWords(14, 0).button).toBe('Make the folders for 14 jobs without one')
    expect(makeFoldersWords(1, 0).button).toBe('Make the folders for 1 job without one')
    expect(makeFoldersWords(0, 0)).toMatchObject({ button: 'Make the folders for', dead: true })
    expect(pastedFolderJobs(jobs).map((j) => j.id)).toEqual(['d'])
  })

  it('counts the pasted folders to look at and the jobs held after the look', () => {
    expect(checkPastedWords(41)).toEqual({ button: 'Check 41 pasted folders', dead: false })
    expect(checkPastedWords(1)).toEqual({ button: 'Check 1 pasted folder', dead: false })
    expect(checkPastedWords(0)).toEqual({ button: 'Check pasted folders', dead: true })
    expect(heldLineWords(0)).toBeNull()
    expect(heldLineWords(1)).toBe('Held: 1 job whose pasted folder the app cannot write to')
    expect(heldLineWords(3)).toBe('Held: 3 jobs whose pasted folder the app cannot write to')
  })

  it('sends the picker’s look-up the typed words alone (v2.6073)', () => {
    expect(pickerQuery('  9003 ')).toBe('9003')
    expect(pickerQuery('Oak  Hollow,(Bldg) C*')).toBe('Oak Hollow Bldg C')
    expect(pickerQuery(' , ')).toBe('')
  })

  it('keeps the office roles and leaves the estimator out', () => {
    for (const r of ['dev', 'master_technician', 'assistant', 'controller']) expect(canSetWhereFilesGo(r)).toBe(true)
    for (const r of ['estimator', 'primary', 'superintendent', 'subcontractor', 'helpers', null]) expect(canSetWhereFilesGo(r)).toBe(false)
  })

  it('keeps every sentence in plain words', () => {
    const sentences = [
      NO_ROOT_YET_WORDS,
      ROOT_FROM_ENV_WORDS,
      APPLIES_FROM_NOW_WORDS,
      FIXED_NAMES_WORDS,
      EVERY_PASTED_OK_WORDS,
      JOB_HAS_NO_FOLDER_WORDS,
      LOOKING_UP_WORDS,
      ...Object.values(FOLDERS_MADE_WORDS),
      rootCardWords(whereFilesGoFromAnswer(answer).root).owner ?? '',
      rootCardWords(whereFilesGoFromAnswer(answer).root).count ?? '',
      makeFoldersWords(3, 1).foot ?? '',
    ]
    for (const s of sentences) expect(plainWordsFailures(s), s).toEqual([])
  })
})

describe('the tidy press (v2.6287)', () => {
  const page = (looked: number, extra: Partial<{ made: number; moved: number; renamed: number; held: number; left: number }> = {}, next: number | null = null, total = 412) => ({
    success: true,
    counts: { looked, made: 0, moved: 0, renamed: 0, in_place: looked, held: 0, left: 0, ...extra },
    held: [] as unknown[],
    line: '',
    next_offset: next,
    total,
  })

  it('counts the live jobs on the button and is dead at zero', () => {
    expect(tidyWords(412)).toEqual({ button: 'Tidy the folders for 412 live jobs', dead: false })
    expect(tidyWords(1)).toEqual({ button: 'Tidy the folders for 1 live job', dead: false })
    expect(tidyWords(0)).toEqual({ button: 'Tidy the folders for live jobs', dead: true })
  })

  it('reads a page of the sweep, never throwing on a thin answer, and names a held job by its id when the label is missing', () => {
    const r = tidySweepFromAnswer({ ...page(25, { made: 3, moved: 12, renamed: 4, held: 2, left: 387 }, 25), held: [{ job_id: 'j9', label: '974 · Mill Creek Lofts', why: 'This folder is in taunya’s My Drive.', kind: 'outside_drive' }, { job_id: 'j10' }, { nope: true }] })
    expect(r.counts).toEqual({ looked: 25, made: 3, moved: 12, renamed: 4, inPlace: 25, held: 2, left: 387 })
    expect(r.held).toEqual([
      { jobId: 'j9', label: '974 · Mill Creek Lofts', why: 'This folder is in taunya’s My Drive.', kind: 'outside_drive' },
      { jobId: 'j10', label: 'job j10', why: '', kind: '' },
    ])
    expect(r.nextOffset).toBe(25)
    expect(r.total).toBe(412)
    expect(r.line).toBe('Looked at 25 jobs: 3 folders made, 12 moved, 4 renamed, 2 held. 387 more to look at.')
    expect(tidySweepFromAnswer(null)).toEqual({ counts: { looked: 0, made: 0, moved: 0, renamed: 0, inPlace: 0, held: 0, left: 0 }, held: [], line: 'Looked at 0 jobs: nothing to do.', nextOffset: null, total: 0 })
  })

  it('walks page by page from the top and stops once every job was looked at, or on an empty page', () => {
    expect(tidyNextOffset(null)).toBe(0)
    expect(tidyNextOffset(tidySweepFromAnswer(page(25, {}, 25)))).toBe(25)
    expect(tidyNextOffset(tidySweepFromAnswer(page(12, {}, 412)))).toBeNull()
    expect(tidyNextOffset(tidySweepFromAnswer(page(0, {}, 400)))).toBeNull()
    expect(tidyNextOffset(tidySweepFromAnswer({ ...page(25, {}, null) }))).toBeNull()
  })

  it('adds the pages up, writes the running words and the line at the end', () => {
    const pages = [tidySweepFromAnswer(page(25, { made: 3, moved: 12, left: 387 }, 25)), tidySweepFromAnswer(page(25, { renamed: 4, held: 2, left: 362 }, 50))]
    const t = tidyTotals(pages)
    expect(t).toEqual({ looked: 50, made: 3, moved: 12, renamed: 4, inPlace: 50, held: 2, left: 362 })
    expect(tidyProgressWords(t, 412)).toBe('Tidying… 50 of 412 · 3 made · 12 moved · 4 renamed · 2 held')
    expect(tidyProgressWords({ ...t, made: 0, moved: 0, renamed: 0, held: 0 }, 412)).toBe('Tidying… 50 of 412')
    expect(tidyDoneWords(t)).toBe('Looked at 50 jobs: 3 folders made, 12 moved, 4 renamed, 2 held.')
    expect(tidyTotals([])).toEqual({ looked: 0, made: 0, moved: 0, renamed: 0, inPlace: 0, held: 0, left: 0 })
  })

  it('reads the holds the rows carry and counts them on the amber line', () => {
    const rows = [job({ id: 'a' }), job({ id: 'b', drive_folder_hold: ' This folder is in taunya’s My Drive. ' }), job({ id: 'c', drive_folder_hold: '' }), job({ id: 'd', drive_folder_hold: null })]
    expect(heldJobs(rows)).toEqual([{ job: rows[1], why: 'This folder is in taunya’s My Drive.' }])
    expect(treeHeldLineWords(0)).toBeNull()
    expect(treeHeldLineWords(1)).toBe('Held: 1 job whose folder is not in the tree')
    expect(treeHeldLineWords(3)).toBe('Held: 3 jobs whose folder is not in the tree')
  })

  it('keeps every word plain', () => {
    for (const w of [UNDER_CUSTOMER_WORDS, APPLIES_FROM_NOW_WORDS, tidyWords(3).button, treeHeldLineWords(3)!, tidyDoneWords({ looked: 5, made: 1, moved: 1, renamed: 1, inPlace: 2, held: 1, left: 0 })]) expect(plainWordsFailures(w)).toEqual([])
  })
})

describe('the Fleet folder on the answer (punch list #270)', () => {
  it('reads the fleet block like the company’s, and null while none is set', () => {
    expect(whereFilesGoFromAnswer({ fleet: { id: 'f1', url: 'https://drive.google.com/drive/folders/f1', ok: true, words: 'The app can write here.', folder: null } }).fleet).toEqual({ id: 'f1', url: 'https://drive.google.com/drive/folders/f1', ok: true, words: 'The app can write here.', folder: null })
    expect(whereFilesGoFromAnswer({}).fleet).toBeNull()
  })
})
