import { describe, expect, it, vi } from 'vitest'

vi.mock('./supabase', () => ({ supabase: { auth: { signOut: vi.fn(async () => ({ error: null })) } } }))

import { SIGN_OUT_WORDS, signOutScope, signOutWithReach, type SignOutIo } from './signOutReach'

function fakeIo(over: Partial<SignOutIo> = {}) {
  const calls: string[] = []
  const io: SignOutIo = {
    signOut: async (scope) => {
      calls.push(`signOut:${scope}`)
    },
    forgetSessionHere: () => calls.push('forget'),
    leaveNotice: (words) => calls.push(`notice:${words}`),
    go: (path) => calls.push(`go:${path}`),
    ...over,
  }
  return { io, calls }
}

describe('signOutReach', () => {
  it('names the auth scope of each reach', () => {
    expect(signOutScope('device')).toBe('local')
    expect(signOutScope('everywhere')).toBe('global')
  })

  it('on this device ends the local session alone, leaves a line and opens the sign-in page', async () => {
    const { io, calls } = fakeIo()
    await signOutWithReach('device', io)
    expect(calls).toEqual(['signOut:local', 'forget', `notice:${SIGN_OUT_WORDS.deviceNotice}`, 'go:/sign-in'])
  })

  it('everywhere does what Sign out always did, with no line', async () => {
    const { io, calls } = fakeIo()
    await signOutWithReach('everywhere', io)
    expect(calls).toEqual(['signOut:global', 'forget', 'go:/sign-in'])
  })

  it('still leaves when the line cannot be kept', async () => {
    const { io, calls } = fakeIo({
      leaveNotice: () => {
        throw new Error('no storage')
      },
    })
    await signOutWithReach('device', io)
    expect(calls).toEqual(['signOut:local', 'forget', 'go:/sign-in'])
  })

  it('names each press for what it ends', () => {
    expect(SIGN_OUT_WORDS.device).toBe('Sign out on this device')
    expect(SIGN_OUT_WORDS.everywhere).toBe('Sign out everywhere')
  })
})
