import { describe, expect, it } from 'vitest'
import { emailFileAsk } from '../documents/emailFileAsks'
import { waysOut } from '../documents/outgoing'
import { textToSend } from '../messages/textOut'
import { parseEmailFiles } from '../../../supabase/functions/_shared/messagesEmailFiles'
import { parseQuoSendBody } from '../quo/rows'
import { JOB_PHOTO_LINK_SECRET_WORDS } from './jobPhotoLink'
import { JOB_PHOTO_SHARE_MAX, type AddedShot } from './jobPhotoShare'
import {
  JOB_PHOTO_SEND_WORDS,
  emailHold,
  sendDoneWords,
  sendEmailHeldWords,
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
  type SendFiledRow,
} from './jobPhotoSend'

const shot = (id: string, description = '', shrunk = true): AddedShot => ({ id, description, shrunk })
const filed = (id: string, over: Partial<SendFiledRow> = {}): SendFiledRow => ({ id, drive_file_id: `1DriveFileOf${id}AbCdEf`, bytes: 310_000, fail_why: null, ...over })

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
  it('holds a photo not filed yet, one with a failed filing and one of no known size, each for its reason', () => {
    expect(emailHold(filed('a'))).toBeNull()
    expect(emailHold(undefined)).toBe('filing')
    expect(emailHold(filed('a', { drive_file_id: null }))).toBe('filing')
    expect(emailHold(filed('a', { drive_file_id: null, fail_why: 'Drive answered 403' }))).toBe('stuck')
    expect(emailHold(filed('a', { bytes: 0 }))).toBe('stuck')
    expect(emailHold(filed('a', { bytes: null }))).toBe('stuck')
  })

  it('sends what is ready by its Drive id under a plain name, and counts what it leaves off', () => {
    const set = sendEmailSet({
      jobLabel: 'ZZ Test Job 2417',
      shots: [shot('a'), shot('b'), shot('c'), shot('d')],
      filed: [filed('a'), filed('b', { drive_file_id: null }), filed('c'), filed('d', { drive_file_id: null, fail_why: 'Drive answered 403' })],
    })
    expect(set.filing).toBe(1)
    expect(set.stuck).toBe(1)
    expect(set.files.map((f) => f.draft)).toEqual([
      { key: 'drive:1DriveFileOfaAbCdEf', name: 'zz-test-job-2417-photo-1.jpg', bytes: 310_000, kind: 'image', from: 'job', planSet: false, portalPage: null },
      { key: 'drive:1DriveFileOfcAbCdEf', name: 'zz-test-job-2417-photo-2.jpg', bytes: 310_000, kind: 'image', from: 'job', planSet: false, portalPage: null },
    ])
    // Never the bytes from this device, which the function would file in the job's Drive a second time.
    expect(set.files.every((f) => f.device === null && f.job === null)).toBe(true)
  })

  it('reaches the function as a drive ask that carries the file, with the plain name and no bytes', () => {
    const set = sendEmailSet({ jobLabel: 'ZZ Test Job 2417', shots: [shot('a'), shot('b')], filed: [filed('a'), filed('b')] })
    const ways = waysOut(
      set.files.map((f) => f.draft),
      'email',
    )
    const asks = ways.map((w) => emailFileAsk(w, { audience: 'customer', hasPortal: false, job: null, device: null }))
    expect(asks).toEqual([
      { key: 'drive:1DriveFileOfaAbCdEf', name: 'zz-test-job-2417-photo-1.jpg', way: 'file', page: null, source: 'drive', ref: '1DriveFileOfaAbCdEf', path: null, mime: '' },
      { key: 'drive:1DriveFileOfbAbCdEf', name: 'zz-test-job-2417-photo-2.jpg', way: 'file', page: null, source: 'drive', ref: '1DriveFileOfbAbCdEf', path: null, mime: '' },
    ])
    // The function's own reader takes the list, and keeps the name the app gave.
    const parsed = parseEmailFiles(asks)
    expect(parsed?.map((a) => [a.source, a.ref, a.name, a.way, a.base64])).toEqual([
      ['drive', '1DriveFileOfaAbCdEf', 'zz-test-job-2417-photo-1.jpg', 'file', null],
      ['drive', '1DriveFileOfbAbCdEf', 'zz-test-job-2417-photo-2.jpg', 'file', null],
    ])
  })

  it('names one photo plainly, with no number', () => {
    expect(sendEmailSet({ jobLabel: 'ZZ Test Job 2417', shots: [shot('a')], filed: [filed('a')] }).files[0]?.draft.name).toBe('zz-test-job-2417-photo.jpg')
  })

  it('says what is left off, one line a reason', () => {
    expect(sendEmailHeldWords({ filing: 0, stuck: 0 })).toEqual([])
    expect(sendEmailHeldWords({ filing: 1, stuck: 0 })).toEqual(['1 photo is still being filed, so it is left off this email. It is ready within about five minutes.'])
    expect(sendEmailHeldWords({ filing: 2, stuck: 1 })).toEqual([
      '2 photos are still being filed, so they are left off this email. They are ready within about five minutes.',
      '1 photo is left off this email, since the app cannot attach it from Drive. A text carries it by the link.',
    ])
    expect(sendEmailHeldWords({ filing: 0, stuck: 3 })).toEqual(['3 photos are left off this email, since the app cannot attach them from Drive. A text carries them by the link.'])
  })

  it('stops an email that would carry no photo, and lets one with a photo go', () => {
    const none = sendEmailSet({ jobLabel: 'ZZ Test Job', shots: [shot('a'), shot('b')], filed: [] })
    expect(none.files).toEqual([])
    expect(none.filing).toBe(2)
    expect(sendEmailStop(none)).toBe('No photo can go on this email, so it is not sent. Send a text, which carries every photo by the link.')
    expect(sendEmailStop(sendEmailSet({ jobLabel: 'ZZ Test Job', shots: [shot('a'), shot('b')], filed: [filed('a')] }))).toBeNull()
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
