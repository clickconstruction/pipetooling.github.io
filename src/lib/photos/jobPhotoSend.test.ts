import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { emailFileAsk } from '../documents/emailFileAsks'
import { waysOut } from '../documents/outgoing'
import { textToSend } from '../messages/textOut'
import { parseEmailFiles } from '../../../supabase/functions/_shared/messagesEmailFiles'
import { parseEmailAsks } from '../../../supabase/functions/_shared/messagesEmailJobPhoto'
import { parseQuoSendBody } from '../quo/rows'
import { JOB_PHOTO_LINK_SECRET_WORDS } from './jobPhotoLink'
import { JOB_PHOTO_SHARE_MAX, type AddedShot } from './jobPhotoShare'
import {
  EMAIL_FILES_NOT_TAKEN,
  JOB_PHOTO_SEND_WORDS,
  emailCarries,
  sendDoneWords,
  sendEmailHeldWords,
  sendEmailRefusalWords,
  sendEmailSet,
  sendEmailStop,
  sendOffered,
  sendOpensOn,
  sendPress,
  sendSet,
  sendShown,
  sendTextLink,
  sendTextNote,
  sendWords,
  type SendKeptRow,
} from './jobPhotoSend'

const JOB = '5d0e7a3c-91b2-4f6e-8a47-2c3b4d5e6f70'
const [A, B, C, D] = ['1a2b3c4d-0001-4a1b-8c2d-000000000001', '1a2b3c4d-0002-4a1b-8c2d-000000000002', '1a2b3c4d-0003-4a1b-8c2d-000000000003', '1a2b3c4d-0004-4a1b-8c2d-000000000004'] as const

const shot = (id: string, description = '', shrunk = true): AddedShot => ({ id, description, shrunk })
/** A photo added a moment ago: in its own bucket, not in Drive yet. */
const kept = (id: string, over: Partial<SendKeptRow> = {}): SendKeptRow => ({ id, storage_path: `${JOB}/${id}.jpg`, drive_file_id: null, bytes: 310_000, ...over })

describe('who is offered the press', () => {
  it('is the office team, the people the send functions let send', () => {
    for (const role of ['dev', 'master_technician', 'assistant', 'controller', 'estimator'] as const) expect(sendOffered(role)).toBe(true)
    for (const role of ['primary', 'helpers', 'superintendent', 'subcontractor'] as const) expect(sendOffered(role)).toBe(false)
    expect(sendOffered(null)).toBe(false)
    expect(sendOffered(undefined)).toBe(false)
  })

  it('is not drawn for a tech, at a secret site, or when the site could not be checked', () => {
    expect(sendShown({ role: 'assistant', site: 'open' })).toBe(true)
    // Still being checked: the press stands, dead, with its count (`sendPress`).
    expect(sendShown({ role: 'assistant', site: 'reading' })).toBe(true)
    expect(sendShown({ role: 'assistant', site: 'secret' })).toBe(false)
    expect(sendShown({ role: 'assistant', site: 'unread' })).toBe(false)
    expect(sendShown({ role: 'primary', site: 'open' })).toBe(false)
    // The link press over it says why, once, in words that cover a send too.
    expect(JOB_PHOTO_LINK_SECRET_WORDS).toContain('do not leave')
  })
})

describe('which photos the press carries', () => {
  it('is the set one link holds: shrunk photos, each once, ten at most, in the order given', () => {
    expect(sendSet([shot('a'), shot('raw', '', false), shot('b'), shot('a')]).map((s) => s.id)).toEqual(['a', 'b'])
    const many = Array.from({ length: 13 }, (_, i) => shot(`p${i}`))
    expect(sendSet(many).map((s) => s.id)).toEqual(many.slice(0, JOB_PHOTO_SHARE_MAX).map((s) => s.id))
    expect(sendSet([])).toEqual([])
  })
})

describe('the press', () => {
  it('names its count and who gets them, and keeps the count while dead', () => {
    expect(sendPress({ ready: 2, busy: false, held: false })).toEqual({ label: 'Send 2 photos to a contact…', dead: false })
    expect(sendPress({ ready: 1, busy: false, held: false })).toEqual({ label: 'Send 1 photo to a contact…', dead: false })
    expect(sendPress({ ready: 2, busy: false, held: true })).toEqual({ label: 'Send 2 photos to a contact…', dead: true })
    expect(sendPress({ ready: 0, busy: false, held: false })).toEqual({ label: 'Send photos to a contact…', dead: true })
    expect(sendPress({ ready: 2, busy: true, held: false })).toEqual({ label: JOB_PHOTO_SEND_WORDS.opening, dead: true })
  })
})

describe('the words that go with the photos', () => {
  it('say how many, the job’s short name and each photo’s own words', () => {
    expect(sendWords({ jobLabel: 'ZZ Test Job 2417', shots: [shot('a', 'Cleanout by the back fence.'), shot('b', ' Main shutoff ')] })).toBe('Here are 2 photos from ZZ Test Job 2417. Cleanout by the back fence. Main shutoff.')
    expect(sendWords({ jobLabel: 'ZZ Test Job 2417', shots: [shot('a')] })).toBe('Here is 1 photo from ZZ Test Job 2417.')
    expect(sendWords({ jobLabel: '  ', shots: [shot('a'), shot('b')] })).toBe('Here are 2 photos from your job.')
  })
})

describe('a text’s link', () => {
  const url = 'https://my.clickplumbing.com/ph/BwcHBwcHBwcHBwcHBwcHBw'

  it('is one line under the words, the link last', () => {
    expect(sendTextLink(url, 2)).toEqual({ text: 'Open them here: ', link: url })
    expect(sendTextLink(url, 1)).toEqual({ text: 'Open it here: ', link: url })
    const sent = textToSend({ body: 'Here are 2 photos from ZZ Test Job 2417.', links: [sendTextLink(url, 2)], reason: null, company: { name: 'ZZ Test Plumbing' } })
    expect(sent.text).toBe(`Here are 2 photos from ZZ Test Job 2417.\nOpen them here: ${url}`)
  })

  it('is a link line `quo-send` takes as it is', () => {
    const body = parseQuoSendBody({ contactId: 'c1', channelId: 'ch1', body: 'Here is 1 photo.', held: false, links: [sendTextLink(url, 1)] })
    expect(body?.links).toEqual([{ text: 'Open it here: ', link: url }])
  })

  it('is explained under the phone', () => {
    expect(sendTextNote(2)).toBe('A text cannot carry a picture. This one carries one link to these 2 photos. The link works for 30 days, and you can turn it off.')
    expect(sendTextNote(1)).toContain('one link to this photo')
  })
})

describe('what an email carries', () => {
  it('carries a photo not filed yet, a filed one and one whose filing failed, and holds one with no picture or no known size', () => {
    // Added a moment ago: its picture is in the photo's own bucket.
    expect(emailCarries(kept('a'))).toBe(true)
    // Filed, and the sweep let the bucket copy go: the function reads it from Drive by the row.
    expect(emailCarries(kept('a', { storage_path: null, drive_file_id: '1DriveFileOfaAbCdEf' }))).toBe(true)
    // Filed, with the bucket's path still on the row, as the sweep leaves it.
    expect(emailCarries(kept('a', { drive_file_id: '1DriveFileOfaAbCdEf' }))).toBe(true)
    expect(emailCarries(undefined)).toBe(false)
    expect(emailCarries(kept('a', { storage_path: null }))).toBe(false)
    expect(emailCarries(kept('a', { bytes: 0 }))).toBe(false)
    expect(emailCarries(kept('a', { bytes: null }))).toBe(false)
  })

  it('sends every photo by its row under a plain name, filed or not, and counts what it leaves off', () => {
    const set = sendEmailSet({
      jobLabel: 'ZZ Test Job 2417',
      shots: [shot(A), shot(B), shot(C), shot(D)],
      kept: [kept(A), kept(B, { storage_path: null }), kept(C, { storage_path: null, drive_file_id: '1DriveFileOfcAbCdEf' })],
    })
    // B has no picture kept, and D's row was not read.
    expect(set.stuck).toBe(2)
    expect(set.files.map((f) => f.draft)).toEqual([
      { key: `jobphoto:${A}`, name: 'zz-test-job-2417-photo-1.jpg', bytes: 310_000, kind: 'image', from: 'job', planSet: false, portalPage: null },
      { key: `jobphoto:${C}`, name: 'zz-test-job-2417-photo-2.jpg', bytes: 310_000, kind: 'image', from: 'job', planSet: false, portalPage: null },
    ])
    // Never the bytes from this device, which the function would file in the job's Drive a second time.
    expect(set.files.every((f) => f.device === null && f.job === null)).toBe(true)
    // Never a Drive id: the function reads the row, so the photo goes whichever side of the sweep it is on.
    expect(JSON.stringify(set.files)).not.toContain('1DriveFileOf')
  })

  it('reaches the function as a job photo ask that carries the file, with the plain name and no bytes', () => {
    const set = sendEmailSet({ jobLabel: 'ZZ Test Job 2417', shots: [shot(A), shot(B)], kept: [kept(A), kept(B)] })
    const ways = waysOut(
      set.files.map((f) => f.draft),
      'email',
    )
    const asks = ways.map((w) => emailFileAsk(w, { audience: 'customer', hasPortal: false, job: null, device: null }))
    expect(asks).toEqual([
      { key: `jobphoto:${A}`, name: 'zz-test-job-2417-photo-1.jpg', way: 'file', page: null, source: 'jobPhoto', ref: A, path: null, mime: '' },
      { key: `jobphoto:${B}`, name: 'zz-test-job-2417-photo-2.jpg', way: 'file', page: null, source: 'jobPhoto', ref: B, path: null, mime: '' },
    ])
    // The function's own reader takes the list, and keeps the name the app gave.
    const parsed = parseEmailAsks(asks)
    expect(parsed?.map((a) => [a.source, a.ref, a.name, a.way, a.base64])).toEqual([
      ['jobPhoto', A, 'zz-test-job-2417-photo-1.jpg', 'file', null],
      ['jobPhoto', B, 'zz-test-job-2417-photo-2.jpg', 'file', null],
    ])
  })

  it('carries ten photos at the bucket’s own cap as files, none turned into a link it cannot make', () => {
    // The bucket takes 2 MB a photo and a send takes ten, which is the 20 MB one email carries, to the byte.
    const ids = Array.from({ length: JOB_PHOTO_SHARE_MAX }, (_, i) => `1a2b3c4d-00${String(i).padStart(2, '0')}-4a1b-8c2d-000000000000`)
    const set = sendEmailSet({ jobLabel: 'ZZ Test Job', shots: ids.map((id) => shot(id)), kept: ids.map((id) => kept(id, { bytes: 2_097_152 })) })
    const ways = waysOut(
      set.files.map((f) => f.draft),
      'email',
    )
    expect(ways.map((w) => w.way)).toEqual(ids.map(() => 'file'))
    expect(parseEmailAsks(ways.map((w) => emailFileAsk(w, { audience: 'customer', hasPortal: false, job: null, device: null })))).toHaveLength(JOB_PHOTO_SHARE_MAX)
  })

  it('names one photo plainly, with no number', () => {
    expect(sendEmailSet({ jobLabel: 'ZZ Test Job 2417', shots: [shot(A)], kept: [kept(A)] }).files[0]?.draft.name).toBe('zz-test-job-2417-photo.jpg')
  })

  it('says what is left off, with its reason', () => {
    expect(sendEmailHeldWords({ stuck: 0 })).toEqual([])
    expect(sendEmailHeldWords({ stuck: 1 })).toEqual(['1 photo is left off this email, since the app has no picture of it to attach. A text carries it by the link.'])
    expect(sendEmailHeldWords({ stuck: 3 })).toEqual(['3 photos are left off this email, since the app has no picture of them to attach. A text carries them by the link.'])
  })

  it('stops an email that would carry no photo, and lets one with a photo go', () => {
    const none = sendEmailSet({ jobLabel: 'ZZ Test Job', shots: [shot(A), shot(B)], kept: [] })
    expect(none.files).toEqual([])
    expect(none.stuck).toBe(2)
    expect(sendEmailStop(none)).toBe('No photo can go on this email, so it is not sent. Send a text, which carries every photo by the link.')
    expect(sendEmailStop(sendEmailSet({ jobLabel: 'ZZ Test Job', shots: [shot(A), shot(B)], kept: [kept(A)] }))).toBeNull()
  })
})

describe('between the merge and the function’s deploy', () => {
  const asks = () => {
    const set = sendEmailSet({ jobLabel: 'ZZ Test Job 2417', shots: [shot(A)], kept: [kept(A)] })
    return waysOut(
      set.files.map((f) => f.draft),
      'email',
    ).map((w) => emailFileAsk(w, { audience: 'customer', hasPortal: false, job: null, device: null }))
  }

  it('the function as deployed before step 6b refuses the list whole, in the words the window maps', () => {
    // The old reader is `parseEmailFiles` alone, which this change leaves as it was: a source it does not know is no list.
    expect(parseEmailFiles(asks())).toBeNull()
    // What it then answers, read from the function itself: a 400 before any line is written.
    const source = readFileSync(resolve(process.cwd(), 'supabase/functions/messages-email/index.ts'), 'utf8')
    expect(source).toContain(`if (!asks) return refuse('badRequest', '${EMAIL_FILES_NOT_TAKEN}', 400)`)
    const refused = source.indexOf(`'${EMAIL_FILES_NOT_TAKEN}'`)
    const written = source.indexOf('.insert(')
    expect(refused).toBeGreaterThan(0)
    expect(written).toBeGreaterThan(refused)
  })

  it('says that refusal with a press this window has, and every other refusal as the function said it', () => {
    expect(sendEmailRefusalWords(EMAIL_FILES_NOT_TAKEN)).toBe('The email could not take the photos just now, so nothing went. Send a text, which carries every photo by the link, or try the email again in a few minutes.')
    expect(sendEmailRefusalWords('That address is not one of theirs.')).toBe('That address is not one of theirs.')
    expect(sendEmailRefusalWords('')).toBe('')
  })
})

describe('the kind the send window opens on', () => {
  it('is an email when they have an address and a photo is ready for one, else a text', () => {
    expect(sendOpensOn({ hasNumber: true, hasEmail: true, emailReady: 2 })).toBe('email')
    expect(sendOpensOn({ hasNumber: true, hasEmail: true, emailReady: 0 })).toBe('text')
    expect(sendOpensOn({ hasNumber: true, hasEmail: false, emailReady: 2 })).toBe('text')
    expect(sendOpensOn({ hasNumber: false, hasEmail: true, emailReady: 0 })).toBe('email')
    expect(sendOpensOn({ hasNumber: false, hasEmail: false, emailReady: 0 })).toBe('text')
  })
})

describe('the words after a send', () => {
  it('say what went, to whom, and where it is kept', () => {
    expect(sendDoneWords('text', 'ZZ Test Customer', 2)).toBe('The text went to ZZ Test Customer with a link to 2 photos. It is on the job’s thread.')
    expect(sendDoneWords('email', 'ZZ Test Customer', 1)).toBe('The email went to ZZ Test Customer with 1 photo. It is on the job’s thread.')
    expect(sendDoneWords('text', ' ', 1)).toBe('The text went to the customer with a link to 1 photo. It is on the job’s thread.')
  })

  it('a job with no customer names the next press', () => {
    expect(JOB_PHOTO_SEND_WORDS.noCustomer).toBe('This job has no customer yet. Add one in Edit Job to send them photos.')
  })
})
