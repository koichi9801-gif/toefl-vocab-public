import { describe, expect, it } from 'vitest'
import { normalizeSuggestion } from './enrich'

describe('normalizeSuggestion', () => {
  it('つづりの候補を整えて返す', () => {
    expect(normalizeSuggestion('recieve', ' receive ')).toBe('receive')
    expect(normalizeSuggestion('in  spite of', 'in  spite  of')).toBeNull()
    expect(normalizeSuggestion('defnitely', 'definitely')).toBe('definitely')
  })

  it('候補なし・空・入力と同じ（大文字小文字だけ違う）は null', () => {
    expect(normalizeSuggestion('mitigate', null)).toBeNull()
    expect(normalizeSuggestion('mitigate', undefined)).toBeNull()
    expect(normalizeSuggestion('mitigate', '  ')).toBeNull()
    expect(normalizeSuggestion('Mitigate', 'mitigate')).toBeNull()
  })

  it('長すぎる候補は捨てる', () => {
    expect(normalizeSuggestion('x', 'a'.repeat(101))).toBeNull()
  })
})
