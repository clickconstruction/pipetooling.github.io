import { beforeEach, describe, expect, it } from 'vitest'
import { walkUpEntry } from '../../../supabase/functions/_shared/signingCode'
import { SIGNING_DEVICE_KEY, forgetUnkeptSigningDevice, newSigningDeviceId, signingDevice, signingDeviceId, type DeviceStore } from './signingDevice'

function store(start: Record<string, string> = {}): DeviceStore & { bag: Record<string, string> } {
  const bag = { ...start }
  return { bag, getItem: (k) => bag[k] ?? null, setItem: (k, v) => void (bag[k] = v) }
}

describe('signingDeviceId', () => {
  beforeEach(() => forgetUnkeptSigningDevice())

  it('makes 32 hex characters from 16 bytes, an id the function reads', () => {
    const id = newSigningDeviceId(new Uint8Array(16).fill(171))
    expect(id).toBe('ab'.repeat(16))
    expect(signingDevice(id)).toBe(id)
  })

  it('keeps a new id, and hands the same one back on the next page', () => {
    const s = store()
    const first = signingDeviceId(s, () => 'a1'.repeat(16))
    expect(s.bag[SIGNING_DEVICE_KEY]).toBe(first)
    expect(signingDeviceId(s, () => 'b2'.repeat(16))).toBe(first)
  })

  it('replaces a kept value that does not read right', () => {
    const s = store({ [SIGNING_DEVICE_KEY]: 'short' })
    expect(signingDeviceId(s, () => 'c3'.repeat(16))).toBe('c3'.repeat(16))
    expect(s.bag[SIGNING_DEVICE_KEY]).toBe('c3'.repeat(16))
  })

  it('holds one id for the page where the browser keeps nothing', () => {
    const first = signingDeviceId(null, () => 'd4'.repeat(16))
    expect(signingDeviceId(null, () => 'e5'.repeat(16))).toBe(first)
  })

  it('holds one id for the page where the store throws', () => {
    const broken: DeviceStore = {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => {
        throw new Error('blocked')
      },
    }
    const first = signingDeviceId(broken, () => 'f6'.repeat(16))
    expect(first).toBe('f6'.repeat(16))
    expect(signingDeviceId(broken, () => 'a7'.repeat(16))).toBe(first)
  })

  it('is what makes one person on a code: the same phone and name come back to one key', () => {
    const s = store()
    const a = walkUpEntry({ name: 'Morgan Hale', device: signingDeviceId(s) })
    const b = walkUpEntry({ name: '  morgan   hale ', device: signingDeviceId(s) })
    expect(a.ok && b.ok && a.entry.key === b.entry.key).toBe(true)
  })
})
