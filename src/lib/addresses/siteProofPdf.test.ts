/**
 * The proof's packet as one PDF (punch list #439, piece 5, part 5b): the list's lines, the press's words, and the
 * merge with real pdf-lib, which goes on past a copy it cannot have. Every company and person here is made up.
 */
import { PDFDocument, PDFPage } from 'pdf-lib'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { plainWordsFailures } from '../plainWords'
import type { SiteProof } from './siteProof'
import {
  buildProofPacket,
  copiesFollowWords,
  downloadLabel,
  downloadOutcomeWords,
  formSignedWords,
  makeProofCopyFetch,
  packetPageWords,
  pdfBlobOfBase64,
  proofCopyFunction,
  proofFileName,
  proofPdfLines,
  type ProofCopy,
  type ProofCopyDeps,
  type ProofPacketInput,
} from './siteProofPdf'

const PROOF: SiteProof = {
  signed: [
    { id: 'a', company: 'Tallgrass Supply Co.', paper: 'Vendor NDA', signer: 'Lena Park, Branch manager', day: 'Nov 12' },
    { id: 'b', company: 'Placeholder Fence Co.', paper: 'Vendor NDA', signer: 'Sam Placeholder, Owner', day: 'Nov 14' },
    { id: 'c', company: 'Sample Electric Supply', paper: 'Site form', signer: '', day: 'Nov 18' },
  ],
  asked: [{ id: 'w', company: 'Example Pipe & Valve', paper: 'Vendor NDA', signer: 'Lee Example', day: 'Nov 20' }],
}
const INPUT: ProofPacketInput = { proof: PROOF, clientName: 'Sample Owner LLC', siteName: 'Old Quarry Ranch', ownWords: '18 of 21 have signed.', todayYmd: '2026-11-27' }
const pdfOf = async (pages: number): Promise<Blob> => {
  const doc = await PDFDocument.create()
  for (let i = 0; i < pages; i++) doc.addPage([612, 792])
  return new Blob([(await doc.save()) as BlobPart], { type: 'application/pdf' })
}
const pagesOf = async (blob: Blob): Promise<number> => (await PDFDocument.load(await blob.arrayBuffer())).getPageCount()
/** A fetched copy's file, whether it came alone or with what the list says beside it. */
const blobOf = (got: Blob | ProofCopy): Blob => ('arrayBuffer' in got ? got : got.blob)
/** A PDF's bytes as the function hands a client's copy back. */
const base64Of = async (blob: Blob): Promise<string> => {
  let bin = ''
  for (const b of new Uint8Array(await blob.arrayBuffer())) bin += String.fromCharCode(b)
  return btoa(bin)
}

describe('the press and what it says after', () => {
  it('names how many signed copies it goes for, and downloads the list alone when nobody has signed', () => {
    expect(downloadLabel(PROOF, false)).toBe('Download with 3 signed copies')
    expect(downloadLabel({ signed: PROOF.signed.slice(0, 1), asked: [] }, false)).toBe('Download with 1 signed copy')
    expect(downloadLabel({ signed: [], asked: PROOF.asked }, false)).toBe('Download the list')
    expect(downloadLabel(PROOF, true)).toBe('Making the PDF…')
  })
  it('says what was attached, and names each copy that was not with its reason', () => {
    expect(downloadOutcomeWords(3, [])).toBe('Downloaded, with 3 signed copies attached.')
    expect(downloadOutcomeWords(1, [])).toBe('Downloaded, with 1 signed copy attached.')
    expect(downloadOutcomeWords(0, [])).toBe('Downloaded the list.')
    expect(downloadOutcomeWords(2, [{ id: 'c', company: 'Sample Electric Supply', paper: 'Site form', reason: 'This paper is a form.' }])).toBe(
      'Downloaded, with 2 of 3 signed copies attached. Not attached: Sample Electric Supply: This paper is a form.',
    )
  })
  it('the file is named for the site, with nothing a file system refuses', () => {
    expect(proofFileName('Old Quarry Ranch')).toBe('The proof - Old Quarry Ranch.pdf')
    expect(proofFileName('Ranch: lot 4/5')).toBe('The proof - Ranch lot 4 5.pdf')
    expect(proofFileName(null)).toBe('The proof.pdf')
  })
  it('the foot says the day and how many copies follow', () => {
    expect(copiesFollowWords('2026-11-27', 3)).toBe('As of Nov 27. The 3 signed copies follow.')
    expect(copiesFollowWords('2026-11-27', 1)).toBe('As of Nov 27. The 1 signed copy follows.')
    expect(copiesFollowWords('2026-11-27', 0)).toBe('As of Nov 27. No signed copy is attached.')
    for (const words of [copiesFollowWords('2026-11-27', 3), copiesFollowWords('2026-11-27', 0), downloadOutcomeWords(3, [])]) expect(plainWordsFailures(words), words).toEqual([])
  })
})

describe('the list page', () => {
  it('says beside each signed company that its copy is attached, or why it is not', () => {
    const lines = proofPdfLines(INPUT, new Set(['a', 'b']), [{ id: 'c', company: 'Sample Electric Supply', paper: 'Site form', reason: 'This paper is a form.' }])
    expect(lines[0]).toEqual({ kind: 'title', text: 'The proof for Sample Owner LLC' })
    expect(lines.filter((l) => l.kind === 'row')).toEqual([
      { kind: 'row', company: 'Tallgrass Supply Co.', right: 'Signed Nov 12', subs: ['Signed by Lena Park, Branch manager', 'Vendor NDA', 'Signed copy attached.'] },
      { kind: 'row', company: 'Placeholder Fence Co.', right: 'Signed Nov 14', subs: ['Signed by Sam Placeholder, Owner', 'Vendor NDA', 'Signed copy attached.'] },
      { kind: 'row', company: 'Sample Electric Supply', right: 'Signed Nov 18', subs: ['Site form', 'Copy not attached. This paper is a form.'] },
      { kind: 'row', company: 'Example Pipe & Valve', right: 'Sent Nov 20', subs: ['Sent to Lee Example', 'Vendor NDA'] },
    ])
    const said = lines.flatMap((l) => ('text' in l ? [l.text] : []))
    expect(said).toContain('Old Quarry Ranch')
    expect(said).toContain('3 companies signed. 1 asked, not yet signed.')
    expect(said).toContain('18 of 21 have signed.')
    expect(said[said.length - 1]).toBe('As of Nov 27. The 2 signed copies follow.')
  })
  it('with nobody signed it says so, and with our own people not asked it says nothing of them', () => {
    const lines = proofPdfLines({ ...INPUT, proof: { signed: [], asked: PROOF.asked }, ownWords: null }, new Set(), [])
    const said = lines.flatMap((l) => ('text' in l ? [l.text] : []))
    expect(said).toContain('No company has signed yet.')
    expect(said).not.toContain('Our own people')
    expect(said[said.length - 1]).toBe('As of Nov 27. No signed copy is attached.')
  })
})

describe('which function hands out a signed copy', () => {
  // A vendor's NDA sent as a form is a form: its copy is the filled form, and it belongs in the packet.
  const deps = (forms: string[], refuse: Record<string, string> = {}) => {
    const asked: string[] = []
    const d: ProofCopyDeps = {
      isForm: async (id) => forms.includes(id),
      openLink: async (fn, id) => {
        asked.push(`${fn} ${id}`)
        if (refuse[id]) throw new Error(refuse[id])
        return `https://files.example/${id}.pdf`
      },
      readFile: async (url) => new Blob([url], { type: 'application/pdf' }),
    }
    return { d, asked }
  }

  it('a form goes to the form’s own function, a paper of words to the paper’s', async () => {
    expect(proofCopyFunction(true)).toBe('open-contract-form-pdf')
    expect(proofCopyFunction(false)).toBe('person-paper-pdf')
    const { d, asked } = deps(['c'])
    const fetchCopy = makeProofCopyFetch(d)
    expect(await blobOf(await fetchCopy('a')).text()).toBe('https://files.example/a.pdf')
    expect(await blobOf(await fetchCopy('c')).text()).toBe('https://files.example/c.pdf')
    expect(asked).toEqual(['person-paper-pdf a', 'open-contract-form-pdf c'])
  })

  it('a form’s copy is attached to the packet, and a form the gate refuses is held with the gate’s own words', async () => {
    const page = await pdfOf(2)
    const { d, asked } = deps(['b', 'c'], { c: 'Only a dev, controller, or pay-approved master can open a signed form.' })
    const packet = await buildProofPacket(INPUT, makeProofCopyFetch({ ...d, readFile: async () => page }))
    expect(asked).toEqual(['person-paper-pdf a', 'open-contract-form-pdf b', 'open-contract-form-pdf c'])
    expect(packet.attached).toBe(2)
    expect(packet.held).toEqual([{ id: 'c', company: 'Sample Electric Supply', paper: 'Site form', reason: 'Only a dev, controller, or pay-approved master can open a signed form.' }])
    // The list's page, then two copies of two pages each.
    expect(await pagesOf(packet.blob)).toBe(5)
  })
})

describe('a copy made to hand to a client (findings 574 to 576)', () => {
  it('a paper’s copy that comes back as the file itself is read from it, and no link is followed', async () => {
    const page = await pdfOf(1)
    const read: string[] = []
    const fetchCopy = makeProofCopyFetch({
      isForm: async () => false,
      openLink: async () => ({ pdfBase64: await base64Of(page) }),
      readFile: async (url) => {
        read.push(url)
        return page
      },
    })
    const got = blobOf(await fetchCopy('a'))
    expect(got.type).toBe('application/pdf')
    expect(await pagesOf(got)).toBe(1)
    expect(read).toEqual([])
    expect(new Uint8Array(await pdfBlobOfBase64(await base64Of(page)).arrayBuffer())).toEqual(new Uint8Array(await page.arrayBuffer()))
  })

  it('a function that answers a link in its place is read as before, so the packet is never short a copy', async () => {
    const page = await pdfOf(1)
    const fetchCopy = makeProofCopyFetch({ isForm: async () => false, openLink: async () => 'https://files.example/a.pdf', readFile: async () => page })
    expect(await pagesOf(blobOf(await fetchCopy('a')))).toBe(1)
  })

  it('says how a form was signed in the paper’s own words, and never the network address', () => {
    expect(formSignedWords({ consentedAt: '2026-11-20T15:14:00Z', drawn: false })).toBe('Signed electronically with a typed name on Nov 20, 2026, 9:14 AM CT. The signer agreed to sign electronically before signing.')
    expect(formSignedWords({ consentedAt: '2026-11-20T15:14:00Z', drawn: true })).toContain('with a drawn signature on Nov 20, 2026, 9:14 AM CT.')
    expect(formSignedWords({ consentedAt: '2026-11-20T15:14:00Z', drawn: true })).not.toContain('IP')
    // The day is the company's: a signature late in the evening in UTC is still that afternoon's.
    expect(formSignedWords({ consentedAt: '2026-11-21T02:05:00Z', drawn: false })).toContain('on Nov 20, 2026, 8:05 PM CT.')
    // A form filed by the office as received kept no consent: nothing is said on a guess.
    expect(formSignedWords({ consentedAt: null, drawn: false })).toBeNull()
    expect(formSignedWords({ consentedAt: 'not a time', drawn: true })).toBeNull()
  })

  it('a form’s copy comes with how it was signed; a paper’s does not ask, and a read that fails says nothing', async () => {
    const page = await pdfOf(1)
    const asked: string[] = []
    const deps: ProofCopyDeps = {
      isForm: async (id) => id !== 'a',
      openLink: async () => 'https://files.example/x.pdf',
      readFile: async () => page,
      formSignedHow: async (id) => {
        asked.push(id)
        if (id === 'c') throw new Error('TypeError: Failed to fetch')
        return id === 'b' ? 'Signed electronically with a typed name on Nov 14, 2026, 9:00 AM CT. The signer agreed to sign electronically before signing.' : null
      },
    }
    const fetchCopy = makeProofCopyFetch(deps)
    expect(await fetchCopy('a')).toBeInstanceOf(Blob)
    expect((await fetchCopy('b')) as ProofCopy).toMatchObject({ signedHow: expect.stringContaining('Signed electronically with a typed name on Nov 14') })
    expect(await fetchCopy('c')).toBeInstanceOf(Blob)
    expect(await fetchCopy('d')).toBeInstanceOf(Blob)
    expect(asked).toEqual(['b', 'c', 'd'])
  })

  it('the list says how an attached form was signed, under its company, and nothing for a form that is not attached', () => {
    const how = new Map([
      ['b', 'Signed electronically with a typed name on Nov 14, 2026, 9:00 AM CT. The signer agreed to sign electronically before signing.'],
      ['c', 'Signed electronically with a drawn signature on Nov 18, 2026, 2:00 PM CT. The signer agreed to sign electronically before signing.'],
    ])
    const lines = proofPdfLines(INPUT, new Set(['a', 'b']), [{ id: 'c', company: 'Sample Electric Supply', paper: 'Site form', reason: 'Its PDF could not be read just now.' }], how)
    const rows = lines.filter((l): l is Extract<(typeof lines)[number], { kind: 'row' }> => l.kind === 'row')
    expect(rows[0]!.subs).toEqual(['Signed by Lena Park, Branch manager', 'Vendor NDA', 'Signed copy attached.'])
    expect(rows[1]!.subs).toEqual(['Signed by Sam Placeholder, Owner', 'Vendor NDA', 'Signed copy attached.', how.get('b')])
    expect(rows[2]!.subs).toEqual(['Site form', 'Copy not attached. Its PDF could not be read just now.'])
  })

  afterEach(() => vi.restoreAllMocks())
  /** What was drawn on the file's pages, in order, with where. */
  const drawn = () => {
    const calls: Array<{ text: string; x: number; y: number; size: number }> = []
    const real = PDFPage.prototype.drawText
    vi.spyOn(PDFPage.prototype, 'drawText').mockImplementation(function (this: PDFPage, text: string, opts?: Parameters<typeof real>[1]) {
      calls.push({ text, x: opts?.x ?? 0, y: opts?.y ?? 0, size: opts?.size ?? 0 })
      return real.call(this, text, opts)
    })
    return calls
  }

  it('every page of the file carries the packet’s own number, the list’s and each copy’s', async () => {
    const calls = drawn()
    const how = 'Signed electronically with a typed name on Nov 14, 2026, 9:00 AM CT. The signer agreed to sign electronically before signing.'
    const packet = await buildProofPacket(INPUT, async (id) => (id === 'b' ? { blob: await pdfOf(2), signedHow: how } : pdfOf(1)))
    expect(await pagesOf(packet.blob)).toBe(5)
    const numbers = calls.filter((c) => c.text.endsWith('of this packet'))
    expect(numbers.map((c) => c.text)).toEqual([1, 2, 3, 4, 5].map((n) => packetPageWords(n, 5)))
    // Small, in the top right corner of a Letter page, inside its edge.
    for (const c of numbers) {
      expect(c.size).toBe(7)
      expect(c.y).toBe(792 - 22)
      expect(c.x).toBeGreaterThan(612 / 2)
      expect(c.x).toBeLessThan(612 - 36)
    }
    // The form's signing line is on the list page, under its company.
    expect(calls.map((c) => c.text).join(' ')).toContain('Signed electronically with a typed name on Nov 14, 2026, 9:00 AM CT.')
    expect(packetPageWords(2, 5)).toBe('Page 2 of 5 of this packet')
    expect(plainWordsFailures(packetPageWords(2, 5))).toEqual([])
  })

  it('a list alone is one page and carries no number', async () => {
    const calls = drawn()
    const packet = await buildProofPacket({ ...INPUT, proof: { signed: [], asked: [] } }, async () => pdfOf(1))
    expect(await pagesOf(packet.blob)).toBe(1)
    expect(calls.filter((c) => c.text.endsWith('of this packet'))).toEqual([])
  })
})

describe('the packet, with real pdf-lib', () => {
  it('is the list page and then every signed copy, in the list’s order', async () => {
    const asked: string[] = []
    const packet = await buildProofPacket(INPUT, async (id) => {
      asked.push(id)
      return pdfOf(id === 'b' ? 2 : 1)
    })
    expect(asked).toEqual(['a', 'b', 'c'])
    expect(packet.attached).toBe(3)
    expect(packet.held).toEqual([])
    expect(packet.blob.type).toBe('application/pdf')
    expect(await pagesOf(packet.blob)).toBe(1 + 1 + 2 + 1)
  })
  it('goes on past a copy it cannot have, and holds it with its reason', async () => {
    const packet = await buildProofPacket(INPUT, async (id) => {
      if (id === 'c') throw new Error('This paper is a form. Open its PDF from the form’s own press.')
      if (id === 'b') return new Blob(['not a pdf'], { type: 'text/plain' })
      return pdfOf(1)
    })
    expect(packet.attached).toBe(1)
    expect(packet.held.map((h) => [h.company, h.id])).toEqual([['Placeholder Fence Co.', 'b'], ['Sample Electric Supply', 'c']])
    expect(packet.held[1]!.reason).toBe('This paper is a form. Open its PDF from the form’s own press.')
    expect(await pagesOf(packet.blob)).toBe(2)
  })
  it('with nobody signed it is the list alone, and asks for no copy', async () => {
    let asked = 0
    const packet = await buildProofPacket({ ...INPUT, proof: { signed: [], asked: PROOF.asked } }, async () => {
      asked += 1
      return pdfOf(1)
    })
    expect(asked).toBe(0)
    expect(await pagesOf(packet.blob)).toBe(1)
  })
  it('a long list runs onto a second page, and a name pdf-lib’s font cannot write does not stop it', async () => {
    const many = Array.from({ length: 30 }, (_, i) => ({ id: `s${i}`, company: `Sample Company ${i} ✓ 株式会社`, paper: 'Vendor NDA', signer: 'A Person, Owner', day: 'Nov 12' }))
    const packet = await buildProofPacket({ ...INPUT, proof: { signed: many, asked: [] } }, async () => {
      throw new Error('offline')
    })
    expect(packet.attached).toBe(0)
    expect(packet.held).toHaveLength(30)
    expect(await pagesOf(packet.blob)).toBeGreaterThan(1)
  })
})
