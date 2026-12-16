import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  TAKEOFF_BEAT_MAX_SECONDS,
  TAKEOFF_BEAT_MAX_TOKENS,
  bridgeSecretMatches,
  readTakeoffBeat,
  takeoffBeatAnswer,
} from '../../../supabase/functions/_shared/takeoffBeat'

// Every id here is made up.
const CT_USER = '11111111-2222-4333-8444-555555555555'
const TOKEN = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`

describe('readTakeoffBeat, the body of a beat from the takeoff tool', () => {
  it('reads the account, the tokens and the seconds', () => {
    expect(readTakeoffBeat({ ct_user_id: CT_USER, tokens: [TOKEN], seconds: 45 })).toEqual({ ok: true, beat: { ctUserId: CT_USER, tokens: [TOKEN], seconds: 45 } })
  })

  it('reads ids in any case, and a token once', () => {
    const read = readTakeoffBeat({ ct_user_id: CT_USER.toUpperCase(), tokens: [TOKEN.toUpperCase(), ` ${TOKEN} `], seconds: 60 })
    expect(read).toEqual({ ok: true, beat: { ctUserId: CT_USER, tokens: [TOKEN], seconds: 60 } })
  })

  it('holds the seconds between nothing and a minute, and reads a missing count as a minute', () => {
    const seconds = (value: unknown) => {
      const read = readTakeoffBeat({ ct_user_id: CT_USER, tokens: [TOKEN], seconds: value })
      return read.ok ? read.beat.seconds : null
    }
    expect(seconds(600)).toBe(TAKEOFF_BEAT_MAX_SECONDS)
    expect(seconds(-5)).toBe(0)
    expect(seconds(12.6)).toBe(13)
    expect(seconds(undefined)).toBe(60)
    expect(seconds('30')).toBe(60)
  })

  it('leaves out a token that is not shaped like one, and takes twenty at most', () => {
    const read = readTakeoffBeat({ ct_user_id: CT_USER, tokens: ['nope', 7, null, ...Array.from({ length: 30 }, (_, i) => uuid(i))], seconds: 60 })
    expect(read.ok && read.beat.tokens.length).toBe(TAKEOFF_BEAT_MAX_TOKENS)
    expect(read.ok && read.beat.tokens[0]).toBe(uuid(0))
  })

  it('reads a project with no view link as a beat with no token: the database answers that no bid holds it', () => {
    expect(readTakeoffBeat({ ct_user_id: CT_USER, tokens: [], seconds: 60 })).toEqual({ ok: true, beat: { ctUserId: CT_USER, tokens: [], seconds: 60 } })
  })

  it('refuses in words a body it cannot read', () => {
    expect(readTakeoffBeat(null)).toEqual({ ok: false, error: 'Send a JSON object with ct_user_id, tokens and seconds.' })
    expect(readTakeoffBeat([])).toEqual({ ok: false, error: 'Send a JSON object with ct_user_id, tokens and seconds.' })
    expect(readTakeoffBeat({ ct_user_id: 'someone', tokens: [TOKEN] })).toEqual({ ok: false, error: 'ct_user_id must be the account id, a uuid.' })
    expect(readTakeoffBeat({ ct_user_id: CT_USER, tokens: TOKEN })).toEqual({ ok: false, error: 'tokens must be a list of view-link tokens.' })
  })
})

describe('bridgeSecretMatches', () => {
  it('matches the same words and nothing else', async () => {
    expect(await bridgeSecretMatches('a made-up secret', 'a made-up secret')).toBe(true)
    expect(await bridgeSecretMatches('a made-up secret', 'another made-up secret')).toBe(false)
    expect(await bridgeSecretMatches('a made-up secre', 'a made-up secret')).toBe(false)
  })

  it('compares every byte of the two digests, and never stops at the first that differs', () => {
    const kernel = readFileSync(join(process.cwd(), 'supabase/functions/_shared/takeoffBeat.ts'), 'utf8')
    const body = kernel.slice(kernel.indexOf('export async function bridgeSecretMatches'), kernel.indexOf('/** What the database function answers'))
    expect(body).toContain('differs |= (a[i] ?? 0) ^ (b[i] ?? 0)')
    expect(body).not.toMatch(/break|=== \(await/)
  })

  it('matches nothing when the header is missing or the secret is not set', async () => {
    expect(await bridgeSecretMatches(null, 'a made-up secret')).toBe(false)
    expect(await bridgeSecretMatches('', 'a made-up secret')).toBe(false)
    expect(await bridgeSecretMatches('a made-up secret', undefined)).toBe(false)
    expect(await bridgeSecretMatches('', '')).toBe(false)
  })
})

describe('takeoffBeatAnswer', () => {
  it('says counted, or why not in the database function own word', () => {
    expect(takeoffBeatAnswer('counted')).toEqual({ counted: true })
    expect(takeoffBeatAnswer('no person linked')).toEqual({ counted: false, why: 'no person linked' })
    expect(takeoffBeatAnswer('no bid holds this project')).toEqual({ counted: false, why: 'no bid holds this project' })
    expect(takeoffBeatAnswer(null)).toEqual({ counted: false, why: 'not counted' })
  })
})

describe('the door itself, read from its source', () => {
  const door = readFileSync(join(process.cwd(), 'supabase/functions/takeoff-beat/index.ts'), 'utf8')
  const migrations = join(process.cwd(), 'supabase/migrations')
  const migration = readFileSync(join(migrations, readdirSync(migrations).find((name) => name.endsWith('_takeoff_tool_beat.sql')) ?? ''), 'utf8')

  it('checks the bridge secret before it reads the body or opens the database', () => {
    const secret = door.indexOf('bridgeSecretMatches(')
    expect(secret).toBeGreaterThan(0)
    expect(secret).toBeLessThan(door.indexOf('req.json()'))
    expect(secret).toBeLessThan(door.indexOf('createClient('))
  })

  it('answers no browser: it sends no CORS header', () => {
    expect(door).not.toContain('Access-Control-Allow-Origin')
  })

  it('writes through the one database function, which only the service role may call', () => {
    expect(door).toContain("admin.rpc('bump_takeoff_tool_activity'")
    expect(door).not.toContain('.from(')
    expect(migration).toContain('REVOKE ALL ON FUNCTION public.bump_takeoff_tool_activity(uuid, text[], integer) FROM PUBLIC, anon, authenticated;')
    expect(migration).toContain('GRANT EXECUTE ON FUNCTION public.bump_takeoff_tool_activity(uuid, text[], integer) TO service_role;')
  })
})
