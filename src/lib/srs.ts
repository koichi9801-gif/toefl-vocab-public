import { addDays } from './date'
import type { Word, WordPatch } from './types'

/** 復習間隔（日）。level 1〜5 に対応 */
export const INT = [1, 3, 7, 14, 30] as const
export const MAX_LEVEL = 6

type SrsState = Pick<Word, 'level' | 'right_count' | 'wrong_count'>

/** 回答結果から次の状態を計算する */
export function applyAnswer(
  word: SrsState,
  correct: boolean,
  today: string,
  now: Date = new Date(),
): WordPatch {
  const answeredAt = now.toISOString()
  if (!correct) {
    return {
      level: 0,
      due: today,
      mastered: false,
      wrong_count: word.wrong_count + 1,
      last_answered_at: answeredAt,
    }
  }
  const level = Math.min(word.level + 1, MAX_LEVEL)
  const mastered = level >= MAX_LEVEL
  return {
    level,
    due: mastered ? null : addDays(today, INT[level - 1]),
    mastered,
    right_count: word.right_count + 1,
    last_answered_at: answeredAt,
  }
}

/** 今日の出題対象か */
export function isDue(word: Pick<Word, 'mastered' | 'due'>, today: string): boolean {
  return !word.mastered && word.due !== null && word.due <= today
}

export function shuffle<T>(arr: readonly T[]): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}
