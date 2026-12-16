/**
 * A signed paper keeps its link (finding 698, punch list #458). The signature used to empty the link's hash, so the
 * link opened again was looked up by a hash no row held and read as a dead link. These hold the functions to the
 * rule from both sides: the signature leaves the link alone, and no road can sign or send a signed paper again.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const source = (file: string): string => readFileSync(resolve(__dirname, '../../../supabase/functions', file), 'utf8')

/** Each write of the papers' table in a file, from its `.from(` to the end of its chain. */
function paperWrites(src: string): string[] {
  return src
    .split(".from('person_contract_documents')")
    .slice(1)
    .map((rest) => rest.slice(0, rest.search(/\n\s*\n|\n {4}if \(|\n {2}if \(/)))
    .filter((chain) => chain.includes('.update('))
}

describe('the signature leaves the link on its row', () => {
  const fn = source('accept-contract/index.ts')

  it('writes neither the link’s hash nor its end', () => {
    const written = fn.slice(fn.indexOf('const basePayload = hasSig'), fn.indexOf('.update(updatePayload)'))
    expect(written).toContain("status: 'signed' as const")
    expect(written).not.toContain('public_token')
    // The one place the function names the hash is the read that finds the row.
    expect(fn.match(/public_token_hash/g)).toHaveLength(1)
  })

  it('signs only a row that is still out, so a kept link never signs twice', () => {
    const sign = fn.slice(fn.indexOf('.update(updatePayload)'))
    expect(sign.slice(0, sign.indexOf('.select('))).toContain(".eq('status', 'sent')")
  })

  it('answers a signature sent again as already signed, before it looks at the link’s end', () => {
    const already = fn.indexOf("JSON.stringify({ ok: true, alreadySigned: true })")
    expect(already).toBeGreaterThan(fn.indexOf(".eq('public_token_hash', tokenHash)"))
    expect(already).toBeLessThan(fn.indexOf("code: 'expired'"))
    expect(already).toBeLessThan(fn.indexOf("if (doc.status !== 'sent')"))
  })
})

describe('the signer’s page reads a signed paper’s link as signed', () => {
  const fn = source('get-contract-for-signer/index.ts')

  it('says already signed before it looks at the link’s end, and hands on nothing of the paper', () => {
    const signed = fn.indexOf("if (r.status === 'signed') {")
    expect(signed).toBeGreaterThan(fn.indexOf(".eq('public_token_hash', tokenHash)"))
    expect(signed).toBeLessThan(fn.indexOf("code: 'expired'"))
    const answer = fn.slice(signed, fn.indexOf("if (r.status !== 'sent') {"))
    expect(answer).toContain("code: 'already_signed'")
    expect(answer).toContain('status: 409')
    for (const kept of ['signing_body_html', 'document_name', 'person_name', 'site_address', 'forName', 'signer_name', 'signing_for']) expect(answer, kept).not.toContain(kept)
  })

  it('says the signer’s kind with it, worked out as the paper’s own read works it out', () => {
    const signed = fn.indexOf("if (r.status === 'signed') {")
    const answer = fn.slice(signed, fn.indexOf("if (r.status !== 'sent') {"))
    expect(answer).toContain('audience: await readAudience(),')
    // One rule for both answers: the paper's read hands on the same value.
    expect(fn.match(/await readAudience\(\)/g)).toHaveLength(2)
    expect(fn.match(/paperAudience\(r, partyContact\)/g)).toHaveLength(1)
    expect(fn.indexOf('const readAudience = async () => {')).toBeLessThan(signed)
  })
})

describe('no road puts a new link on a signed paper', () => {
  it.each([
    ['send-contract-for-signature/index.ts', 2],
    ['get-contract-signing-link-for-self/index.ts', 1],
    ['remind-person-papers/index.ts', 1],
    ['_shared/signingCodeOpen.ts', 1],
  ])('%s mints a link only on a paper that is not signed', (file, count) => {
    const minting = paperWrites(source(file)).filter((chain) => chain.includes('public_token_hash'))
    expect(minting).toHaveLength(count)
    for (const chain of minting) expect(chain).toMatch(/\.in\('status', \['unsent', 'sent'\]\)|\.eq\('status', 'sent'\)/)
  })
})
