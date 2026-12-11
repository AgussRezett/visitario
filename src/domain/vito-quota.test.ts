import { describe, expect, it } from 'vitest'
import { vitoUsage } from './vito-quota'

describe('vitoUsage', () => {
  it('the ring shows the closer limit, in percents', () => {
    expect(vitoUsage({ monthUsed: 100, monthLimit: 2000, myToday: 12, myDailyLimit: 40 })).toEqual({
      percent: 30, day: { used: 30, left: 70 }, month: { used: 5, left: 95 }, closed: null,
    })
    expect(vitoUsage({ monthUsed: 1900, monthLimit: 2000, myToday: 2, myDailyLimit: 40 }).percent).toBe(95)
  })
  it('no daily limit: only the month', () => {
    expect(vitoUsage({ monthUsed: 0, monthLimit: 2000, myToday: 9, myDailyLimit: null })).toMatchObject({ percent: 0, day: null })
  })
  it('a little use shows, and 100 % only when nothing is left', () => {
    expect(vitoUsage({ monthUsed: 1, monthLimit: 2000, myToday: 0, myDailyLimit: 40 }).month.used).toBe(1)
    expect(vitoUsage({ monthUsed: 0, monthLimit: 2000, myToday: 399, myDailyLimit: 400 }).day?.used).toBe(99)
  })
  it('closed: by the day, the month or the plan', () => {
    expect(vitoUsage({ monthUsed: 0, monthLimit: 2000, myToday: 40, myDailyLimit: 40 })).toMatchObject({ closed: 'day', percent: 100 })
    expect(vitoUsage({ monthUsed: 2000, monthLimit: 2000, myToday: 0, myDailyLimit: 40 }).closed).toBe('month')
    expect(vitoUsage({ monthUsed: 0, monthLimit: 0, myToday: 0, myDailyLimit: 40 }).closed).toBe('plan')
  })
})
