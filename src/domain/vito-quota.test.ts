import { describe, expect, it } from 'vitest'
import { vitoQuota } from './vito-quota'

describe('vitoQuota', () => {
  it('the day, when it is closer than the month', () => {
    expect(vitoQuota({ monthUsed: 100, monthLimit: 2000, myToday: 12, myDailyLimit: 40 })).toEqual({ text: 'Te quedan 28 preguntas hoy', left: 28, used: 30, low: false })
  })
  it('few left stands out; one is singular', () => {
    expect(vitoQuota({ monthUsed: 0, monthLimit: 2000, myToday: 39, myDailyLimit: 40 })).toMatchObject({ text: 'Te queda 1 pregunta hoy', low: true })
  })
  it('the month, when it is closer (or there is no daily limit)', () => {
    expect(vitoQuota({ monthUsed: 1990, monthLimit: 2000, myToday: 3, myDailyLimit: null })).toMatchObject({ text: 'Quedan 10 preguntas este mes en tu empresa', left: 10, low: true })
  })
  it('closed: why, and when it comes back', () => {
    expect(vitoQuota({ monthUsed: 0, monthLimit: 2000, myToday: 40, myDailyLimit: 40 })).toMatchObject({ left: 0, text: 'Ya usaste tus preguntas de hoy: mañana se renuevan.' })
    expect(vitoQuota({ monthUsed: 2000, monthLimit: 2000, myToday: 0, myDailyLimit: 40 }).text).toContain('se renuevan el 1')
    expect(vitoQuota({ monthUsed: 0, monthLimit: 0, myToday: 0, myDailyLimit: 40 }).text).toContain('no está incluido')
  })
})
