import { afterEach, describe, expect, it } from 'vitest'
import { decideAutoReload, type AutoReloadSnapshot } from './autoReload'
import { SIGN_IN_LINK_HOLD, landSignInLink, signInLinkTokens } from './signInLinkLanding'
import { __resetUnsavedWorkForTests, holdUnsavedWork, unsavedHoldCount, unsavedHoldLabels } from './unsavedWork'

afterEach(() => __resetUnsavedWorkForTests())

describe('signInLinkTokens', () => {
  it('reads the two tokens of a sign-in link', () => {
    expect(signInLinkTokens('#access_token=aaa&refresh_token=bbb&type=magiclink')).toEqual({ accessToken: 'aaa', refreshToken: 'bbb' })
    expect(signInLinkTokens('access_token=aaa&refresh_token=bbb&type=magiclink&expires_in=3600')).toEqual({ accessToken: 'aaa', refreshToken: 'bbb' })
  })

  it('leaves every other address alone', () => {
    expect(signInLinkTokens('')).toBeNull()
    expect(signInLinkTokens(null)).toBeNull()
    expect(signInLinkTokens('#the-month-rule')).toBeNull()
    // A password reset and an invite are read by their own pages.
    expect(signInLinkTokens('#access_token=aaa&refresh_token=bbb&type=recovery')).toBeNull()
    expect(signInLinkTokens('#access_token=aaa&refresh_token=bbb&type=invite')).toBeNull()
    expect(signInLinkTokens('#access_token=aaa&type=magiclink')).toBeNull()
    expect(signInLinkTokens('#refresh_token=bbb&type=magiclink')).toBeNull()
  })
})

describe('landSignInLink', () => {
  it('takes the hold before the address is cleared and gives it back after the store settles', async () => {
    const order: string[] = []
    let settle: (answer: { error: null }) => void = () => {}
    const landing = landSignInLink({
      hold: (label) => {
        order.push(`hold ${label}`)
        const release = holdUnsavedWork(label)
        return () => {
          order.push('release')
          release()
        }
      },
      clearAddress: () => order.push(`clear with ${unsavedHoldCount()} held`),
      store: () => {
        order.push('store')
        return new Promise<{ error: null }>((resolve) => {
          settle = resolve
        })
      },
    })
    // The store is out: the tokens are in neither the address nor the device, and the hold stands.
    expect(order).toEqual([`hold ${SIGN_IN_LINK_HOLD}`, 'clear with 1 held', 'store'])
    expect(unsavedHoldLabels()).toEqual([SIGN_IN_LINK_HOLD])
    settle({ error: null })
    await expect(landing).resolves.toEqual({ error: null })
    expect(order[order.length - 1]).toBe('release')
    expect(unsavedHoldCount()).toBe(0)
  })

  it('hands back a refusal as it came, with the hold given back', async () => {
    const refusal = { error: { message: 'made-up refusal' } }
    await expect(landSignInLink({ hold: holdUnsavedWork, clearAddress: () => {}, store: async () => refusal })).resolves.toBe(refusal)
    expect(unsavedHoldCount()).toBe(0)
  })

  it('gives the hold back when the store throws', async () => {
    await expect(
      landSignInLink({
        hold: holdUnsavedWork,
        clearAddress: () => {},
        store: async () => {
          throw new Error('made-up lost signal')
        },
      }),
    ).rejects.toThrow('made-up lost signal')
    expect(unsavedHoldCount()).toBe(0)
  })

  it('keeps the self-update from reloading a landing at first paint', async () => {
    const firstPaint = (unsavedHolds: number): AutoReloadSnapshot => ({
      updateWaiting: true,
      framed: false,
      msSinceLastAutoReload: null,
      msSinceDismissed: null,
      typedText: false,
      unsavedHolds,
      inFlightWrites: 0,
      editableFocused: false,
      dialogOpen: false,
      moment: 'first-paint',
      interacted: false,
      msSinceLoad: 400,
    })
    // With no hold this is the reload that spent the link.
    expect(decideAutoReload(firstPaint(0)).reload).toBe(true)
    let during: boolean | null = null
    await landSignInLink({
      hold: holdUnsavedWork,
      clearAddress: () => {},
      store: async () => {
        during = decideAutoReload(firstPaint(unsavedHoldCount())).reload
        return { error: null }
      },
    })
    expect(during).toBe(false)
  })
})
