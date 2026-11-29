import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
// @ts-expect-error — the script runs on bare Node, so its kernel is plain JS with no types
import * as kernel from '../../scripts/lib/envFiles.mjs'

/**
 * scripts/lib/envFiles.mjs reads Vite's env files for scripts/dev-pane-login.mjs (finding 468): the script read
 * `.env.local` alone and stopped on a checkout that keeps the project's address in `.env`. Made-up values only.
 */
const k = kernel as {
  parseEnvText: (text: string) => Record<string, string>
  mergeEnvTexts: (texts: string[]) => Record<string, string>
  envFileOrder: (root: string, mainCheckout: string | null) => string[]
}

describe('parseEnvText', () => {
  it('reads a name and its value, and takes the quotes off', () => {
    expect(k.parseEnvText('A=1\nB="two"\nC=\'three\'')).toEqual({ A: '1', B: 'two', C: 'three' })
  })

  it('skips a comment, a blank line and a line with no equals sign', () => {
    expect(k.parseEnvText('# A=1\n\nnot a setting\n  B = 2  ')).toEqual({ B: '2' })
  })

  it('keeps an equals sign inside a value', () => {
    expect(k.parseEnvText('KEY=abc=def==')).toEqual({ KEY: 'abc=def==' })
  })
})

describe('mergeEnvTexts', () => {
  it('reads the address from .env and the secret from .env.local', () => {
    const env = k.mergeEnvTexts(['VITE_SUPABASE_URL=https://example.test\nVITE_SUPABASE_ANON_KEY=public', 'VITE_DEV_LOGIN_SECRET=made-up'])
    expect(env).toEqual({ VITE_SUPABASE_URL: 'https://example.test', VITE_SUPABASE_ANON_KEY: 'public', VITE_DEV_LOGIN_SECRET: 'made-up' })
  })

  it('lets a later file win over an earlier one', () => {
    expect(k.mergeEnvTexts(['A=old\nB=kept', 'A=new'])).toEqual({ A: 'new', B: 'kept' })
  })

  it('never lets an empty value hide a set one', () => {
    expect(k.mergeEnvTexts(['A=set', 'A='])).toEqual({ A: 'set' })
  })
})

describe('envFileOrder', () => {
  it('reads a checkout’s own two files, .env first', () => {
    expect(k.envFileOrder('/repo', null)).toEqual(['/repo/.env', '/repo/.env.local'])
  })

  it('reads the main checkout’s two files under a worktree’s own', () => {
    expect(k.envFileOrder('/repo/.claude/worktrees/w', '/repo')).toEqual(['/repo/.env', '/repo/.env.local', '/repo/.claude/worktrees/w/.env', '/repo/.claude/worktrees/w/.env.local'])
  })
})

describe('scripts/dev-pane-login.mjs', () => {
  it('reads its env through the kernel, never .env.local alone', () => {
    const source = readFileSync(join(process.cwd(), 'scripts/dev-pane-login.mjs'), 'utf8')
    expect(source).toContain("from './lib/envFiles.mjs'")
    expect(source).not.toContain('function readEnvLocal')
  })
})
