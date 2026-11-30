// @vitest-environment jsdom
/**
 * The presses a map wears in its corner (punch list #395): on a phone each stands a fingertip tall (finding 642:
 * **From above** and **Streets** stood 36 on a painted map's shared page), and at a desk they are drawn as they were.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MapViewControl } from './MapViewControl'

afterEach(() => cleanup())

describe('MapViewControl', () => {
  it('on a phone both view presses stand a fingertip tall, under the name the map gives its photograph', () => {
    render(<MapViewControl layer="satellite" onLayer={() => {}} isMobile satelliteLabel="From above" />)
    const presses = [screen.getByRole('button', { name: 'From above' }), screen.getByRole('button', { name: 'Streets' })]
    for (const p of presses) expect(p.style.minHeight, p.textContent ?? '').toBe('44px')
    expect(presses[0]!.getAttribute('aria-pressed')).toBe('true')
    expect(presses[1]!.getAttribute('aria-pressed')).toBe('false')
  })

  it('at a desk no height is set, and a press picks its view', () => {
    const onLayer = vi.fn()
    render(<MapViewControl layer="streets" onLayer={onLayer} isMobile={false} />)
    const satellite = screen.getByRole('button', { name: 'Satellite' })
    expect(satellite.style.minHeight).toBe('')
    fireEvent.click(satellite)
    expect(onLayer).toHaveBeenCalledWith('satellite')
  })
})
