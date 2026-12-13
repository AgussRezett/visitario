import { describe, expect, it } from 'vitest'
import { contextLabel, contextPrompt, screenContext } from './vito-context'

const P = '01a12c4b-1169-7e4b-85ba-aedf5c6d965b'

describe('screenContext', () => {
  it('reads the screen from the path, with its date', () => {
    expect(screenContext(`/s/today/${P.toUpperCase()}`, { date: '2026-12-13' })).toEqual({ kind: 'member_day', person: P, date: '2026-12-13' })
    expect(screenContext('/s/today', { date: 'mañana' })).toEqual({ kind: 'team_day' })
    expect(screenContext(`/stores/${P}`)).toEqual({ kind: 'store', store: P })
    expect(screenContext(`/s/clients/${P}/`)).toEqual({ kind: 'store', store: P })
    expect(screenContext('/s/review')).toEqual({ kind: 'review' })
    expect(screenContext('/s/stores')).toEqual({ kind: 'directory' })
  })
  it('nothing where Vito has nothing to add, or the id is not one', () => {
    expect(screenContext('/profile')).toBeNull()
    expect(screenContext('/s/today/diego')).toBeNull()
    expect(screenContext('/s/vito')).toBeNull()
  })
  it('says it in plain words', () => {
    expect(contextLabel({ kind: 'member_day', person: P })).toBe('Esta jornada')
    expect(contextPrompt({ kind: 'store', store: P })).toBe('¿Qué querés saber de este local?')
    expect(contextPrompt(null)).toBe('¿En qué te ayudo?')
  })
})
