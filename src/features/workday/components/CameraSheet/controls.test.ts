import { describe, expect, it } from 'vitest'
import { activeLens, exposureLabel, fit, lensesFor, readCaps, zoomLabel } from './controls'

describe('readCaps', () => {
  it('Android: focus, light, zoom and the flashlight', () => {
    const caps = readCaps({
      zoom: { min: 0.6, max: 8, step: 0.1 }, focusMode: ['manual', 'single-shot', 'continuous'], focusDistance: { min: 0.1, max: 10, step: 0.01 },
      pointsOfInterest: true, exposureCompensation: { min: -2, max: 2, step: 0.1667 }, torch: true,
    })
    expect(caps).toMatchObject({ tapFocus: true, autoFocus: true, torch: true, zoom: { min: 0.6, max: 8 }, manualFocus: { min: 0.1, max: 10 }, exposure: { min: -2, max: 2 } })
  })

  it('iPhone: zoom and nothing else; an empty or broken capability is no control', () => {
    expect(readCaps({ zoom: { min: 1, max: 10 }, focusMode: [], exposureCompensation: { min: 0, max: 0 } })).toEqual({
      zoom: { min: 1, max: 10, step: 0.09 }, tapFocus: false, autoFocus: false, manualFocus: null, exposure: null, torch: false,
    })
    expect(readCaps({ torch: [false, true] }).torch).toBe(true)
  })
})

describe('labels and steps', () => {
  it('says the zoom and the light as a camera does', () => {
    expect([0.5, 1, 1.44, 2].map(zoomLabel)).toEqual(['0.5x', '1x', '1.4x', '2x'])
    expect([0, 0.66, -1.33, 0.04].map(exposureLabel)).toEqual(['0', '+0.7', '−1.3', '0'])
  })

  it('keeps a value inside the range and on its steps', () => {
    expect(fit(3.1, { min: 1, max: 10, step: 0.5 })).toBe(3)
    expect(fit(0.2, { min: 0.5, max: 10, step: 0.1 })).toBe(0.5)
    expect(fit(12, { min: 1, max: 10, step: 0.1 })).toBe(10)
  })
})

describe('lensesFor', () => {
  const main = 'cam-0'
  it('Android with a zoom below 1: 0.6x, 1x and 2x on the same camera', () => {
    expect(lensesFor({ deviceId: main, zoom: { min: 0.6, max: 8, step: 0.1 } }, [{ deviceId: main, label: 'camera2 0, facing back' }])).toEqual([
      { label: '0.6x', deviceId: main, zoom: 0.6 },
      { label: '1x', deviceId: main, zoom: 1 },
      { label: '2x', deviceId: main, zoom: 2 },
    ])
  })

  it('iPhone: the ultra wide and the telephoto are their own cameras (in Spanish too)', () => {
    const cameras = [
      { deviceId: main, label: 'Cámara trasera' },
      { deviceId: 'u', label: 'Cámara trasera ultra gran angular' },
      { deviceId: 't', label: 'Cámara trasera teleobjetivo' },
      { deviceId: 'd', label: 'Cámara trasera doble gran angular' },
      { deviceId: 'f', label: 'Cámara frontal' },
    ]
    expect(lensesFor({ deviceId: main, zoom: { min: 1, max: 1.5, step: 0.1 } }, cameras).map((l) => [l.label, l.deviceId])).toEqual([['0.5x', 'u'], ['1x', main], ['Tele', 't']])
  })

  it('rear cameras without a telling name are offered as they come; one alone is nothing to choose', () => {
    const cameras = [{ deviceId: main, label: 'camera2 0, facing back' }, { deviceId: 'c1', label: 'camera2 1, facing front' }, { deviceId: 'c2', label: 'camera2 2, facing back' }]
    expect(lensesFor({ deviceId: main, zoom: null }, cameras).map((l) => l.label)).toEqual(['1x', 'Lente 2'])
    expect(lensesFor({ deviceId: main, zoom: null }, cameras.slice(0, 2))).toEqual([])
  })

  it('the lens on: the camera open and the preset at or below the zoom', () => {
    const lenses = lensesFor({ deviceId: main, zoom: { min: 0.5, max: 8, step: 0.1 } }, [])
    expect(activeLens(lenses, main, 0.5)).toBe(0)
    expect(activeLens(lenses, main, 1.6)).toBe(1)
    expect(activeLens(lenses, main, 4)).toBe(2)
    const own = [{ label: '0.5x', deviceId: 'u', zoom: null }, { label: '1x', deviceId: main, zoom: 1 }]
    expect(activeLens(own, 'u', 1)).toBe(0)
  })
})
