import { describe, expect, it } from 'vitest'
import { keyToAction } from './quizKeys'

describe('keyToAction', () => {
  it('クイズ中でなければ何もしない', () => {
    expect(keyToAction('1', { mode: 'idle' })).toBeNull()
    expect(keyToAction('s', { mode: 'idle' })).toBeNull()
  })

  it('4択では 1〜選択肢数 で選ぶ', () => {
    const s = { mode: 'choice', count: 4 } as const
    expect(keyToAction('1', s)).toEqual({ type: 'pick', index: 0 })
    expect(keyToAction('4', s)).toEqual({ type: 'pick', index: 3 })
    expect(keyToAction('5', s)).toBeNull()
    expect(keyToAction('0', s)).toBeNull()
    expect(keyToAction('Enter', s)).toBeNull()
  })

  it('S はクイズ中ならいつでも発音', () => {
    expect(keyToAction('s', { mode: 'choice', count: 4 })).toEqual({ type: 'speak' })
    expect(keyToAction('S', { mode: 'answered' })).toEqual({ type: 'speak' })
    expect(keyToAction('s', { mode: 'self-revealed' })).toEqual({ type: 'speak' })
  })

  it('回答後は Enter で次へ', () => {
    expect(keyToAction('Enter', { mode: 'answered' })).toEqual({ type: 'next' })
    expect(keyToAction('1', { mode: 'answered' })).toBeNull()
  })

  it('自己採点: Space で答え表示、表示後に ← 覚えてた / → 忘れてた', () => {
    expect(keyToAction(' ', { mode: 'self-hidden' })).toEqual({ type: 'reveal' })
    expect(keyToAction('ArrowLeft', { mode: 'self-hidden' })).toBeNull()
    expect(keyToAction('ArrowLeft', { mode: 'self-revealed' })).toEqual({ type: 'remembered' })
    expect(keyToAction('ArrowRight', { mode: 'self-revealed' })).toEqual({ type: 'forgot' })
    expect(keyToAction(' ', { mode: 'self-revealed' })).toBeNull()
  })
})
