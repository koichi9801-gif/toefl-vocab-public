/**
 * 追加のテスト（練習）。今日の出題が終わった後でも何度でもできる。
 * 記録は不正解のときだけ反映する（段階0・今日に戻す）。正解しても段階は進めない。
 */
import { localDateOf } from './date'
import { applyAnswer, shuffle } from './srs'
import type { Word, WordPatch } from './types'

export type PracticeMode = 'today' | 'weak' | 'all'

export const PRACTICE_SIZE = 20

export const PRACTICE_MODES: { mode: PracticeMode; label: string }[] = [
  { mode: 'today', label: '今日答えた単語' },
  { mode: 'weak', label: '苦手な単語' },
  { mode: 'all', label: '習得以外の全部' },
]

/** 出題候補（並びは weak のみ意味がある: 不正解の多い順） */
export function practiceCandidates(words: readonly Word[], mode: PracticeMode, today: string): Word[] {
  switch (mode) {
    case 'today':
      return words.filter((w) => w.last_answered_at !== null && localDateOf(w.last_answered_at) === today)
    case 'weak':
      return words
        .filter((w) => !w.mastered && w.wrong_count > 0)
        .sort((a, b) => b.wrong_count - a.wrong_count || a.right_count - b.right_count)
    case 'all':
      return words.filter((w) => !w.mastered)
  }
}

/** 出題する単語の id（最大 PRACTICE_SIZE 語、シャッフル済み） */
export function pickPractice(words: readonly Word[], mode: PracticeMode, today: string): string[] {
  const candidates = practiceCandidates(words, mode, today)
  // 苦手は上位から、それ以外はランダムに選ぶ
  const chosen = mode === 'weak' ? candidates.slice(0, PRACTICE_SIZE) : shuffle(candidates).slice(0, PRACTICE_SIZE)
  return shuffle(chosen.map((w) => w.id))
}

/** 練習の回答で書き込む内容。正解なら null（何も変えない） */
export function applyPracticeAnswer(
  word: Pick<Word, 'level' | 'right_count' | 'wrong_count'>,
  correct: boolean,
  today: string,
  now: Date = new Date(),
): WordPatch | null {
  return correct ? null : applyAnswer(word, false, today, now)
}
