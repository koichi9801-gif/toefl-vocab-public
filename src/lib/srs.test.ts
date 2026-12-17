import { describe, expect, it } from 'vitest'
import { addDays, localToday } from './date'
import { applyAnswer, isDue } from './srs'

const base = { level: 0, right_count: 0, wrong_count: 0 }

describe('date', () => {
  it('ローカル日付を返す', () => {
    // 日本時間 1/1 0:30 は UTC だと前日だが、ローカル日付で 1/1 になる
    expect(localToday(new Date(2026, 0, 1, 0, 30))).toBe('2026-01-01')
  })
  it('月・年をまたいで日数を足せる', () => {
    expect(addDays('2026-01-31', 1)).toBe('2026-02-01')
    expect(addDays('2026-12-25', 7)).toBe('2027-01-01')
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
  })
})

describe('applyAnswer', () => {
  const today = '2026-12-09'

  it('正解で段階が進み、間隔どおりに次回日が決まる', () => {
    const expected = ['2026-12-10', '2026-12-12', '2026-12-16', '2026-12-23', '2027-01-08']
    let w = { ...base }
    for (let i = 0; i < 5; i++) {
      const p = applyAnswer(w, true, today)
      expect(p.level).toBe(i + 1)
      expect(p.due).toBe(expected[i])
      expect(p.mastered).toBe(false)
      w = { ...w, level: p.level!, right_count: p.right_count! }
    }
    expect(w.right_count).toBe(5)
  })

  it('level 5 で正解すると習得', () => {
    const p = applyAnswer({ ...base, level: 5 }, true, today)
    expect(p).toMatchObject({ level: 6, mastered: true, due: null })
  })

  it('不正解で level 0・今日に戻る', () => {
    const p = applyAnswer({ ...base, level: 4, wrong_count: 2 }, false, today)
    expect(p).toMatchObject({ level: 0, due: today, mastered: false, wrong_count: 3 })
  })
})

describe('isDue', () => {
  it('期日が今日以前かつ未習得なら出題', () => {
    expect(isDue({ mastered: false, due: '2026-12-09' }, '2026-12-09')).toBe(true)
    expect(isDue({ mastered: false, due: '2026-12-01' }, '2026-12-09')).toBe(true)
    expect(isDue({ mastered: false, due: '2026-12-10' }, '2026-12-09')).toBe(false)
    expect(isDue({ mastered: true, due: null }, '2026-12-09')).toBe(false)
  })
})
