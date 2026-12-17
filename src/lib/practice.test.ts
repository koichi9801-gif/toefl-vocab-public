import { describe, expect, it } from 'vitest'
import { applyPracticeAnswer, pickPractice, practiceCandidates, PRACTICE_SIZE } from './practice'
import type { Word } from './types'

const today = '2026-12-11'
let n = 0
function word(p: Partial<Word>): Word {
  n++
  return {
    id: `w${n}`, user_id: 'u', word: `word${n}`, pos: null, meaning: null, example: null, example_ja: null,
    level: 1, due: '2026-12-12', mastered: false, right_count: 0, wrong_count: 0, last_answered_at: null,
    created_at: '2026-12-01T00:00:00Z', ...p,
  }
}

describe('practiceCandidates', () => {
  it('today: 今日（ローカル日付）答えた単語。習得済みも含む', () => {
    const a = word({ last_answered_at: new Date(2026, 11, 11, 0, 30).toISOString() }) // 日本時間の深夜（UTCでは前日）
    const b = word({ last_answered_at: new Date(2026, 11, 11, 21, 0).toISOString(), mastered: true, level: 6 })
    const c = word({ last_answered_at: new Date(2026, 11, 10, 23, 59).toISOString() })
    const d = word({})
    expect(practiceCandidates([a, b, c, d], 'today', today).map((w) => w.id)).toEqual([a.id, b.id])
  })

  it('weak: 不正解のある未習得の単語を、不正解の多い順に', () => {
    const a = word({ wrong_count: 1 })
    const b = word({ wrong_count: 3 })
    const c = word({ wrong_count: 0 })
    const d = word({ wrong_count: 5, mastered: true })
    expect(practiceCandidates([a, b, c, d], 'weak', today).map((w) => w.id)).toEqual([b.id, a.id])
  })

  it('all: 習得以外の全部', () => {
    const a = word({})
    const b = word({ mastered: true })
    expect(practiceCandidates([a, b], 'all', today).map((w) => w.id)).toEqual([a.id])
  })
})

describe('pickPractice', () => {
  it(`最大 ${PRACTICE_SIZE} 語。苦手は不正解の多い上位から選ぶ`, () => {
    const ws = Array.from({ length: 30 }, (_, i) => word({ wrong_count: i + 1 }))
    const ids = pickPractice(ws, 'weak', today)
    expect(ids).toHaveLength(PRACTICE_SIZE)
    expect(new Set(ids)).toEqual(new Set(ws.slice(10).map((w) => w.id)))
    expect(pickPractice(ws, 'all', today)).toHaveLength(PRACTICE_SIZE)
  })
})

describe('applyPracticeAnswer', () => {
  it('正解なら何も変えない', () => {
    expect(applyPracticeAnswer({ level: 3, right_count: 2, wrong_count: 0 }, true, today)).toBeNull()
  })
  it('不正解なら通常と同じく段階0・今日に戻す', () => {
    expect(applyPracticeAnswer({ level: 3, right_count: 2, wrong_count: 1 }, false, today)).toMatchObject({
      level: 0,
      due: today,
      mastered: false,
      wrong_count: 2,
    })
  })
})
