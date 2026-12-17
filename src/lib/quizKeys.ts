/** PC のキーボード操作: 1〜4で選択、Enterで次へ、Sで発音、Spaceで答え表示、←覚えてた / →忘れてた */

export type QuizKeyState =
  | { mode: 'idle' }
  | { mode: 'choice'; count: number } // 4択の回答待ち
  | { mode: 'self-hidden' } // 自己採点・答えを見る前
  | { mode: 'self-revealed' } // 自己採点・答えを見た後
  | { mode: 'answered' } // 4択の回答後

export type QuizKeyAction =
  | { type: 'pick'; index: number }
  | { type: 'next' }
  | { type: 'speak' }
  | { type: 'reveal' }
  | { type: 'remembered' }
  | { type: 'forgot' }

export function keyToAction(key: string, state: QuizKeyState): QuizKeyAction | null {
  if (state.mode === 'idle') return null
  if (key === 's' || key === 'S') return { type: 'speak' }
  switch (state.mode) {
    case 'choice': {
      const n = /^[1-9]$/.test(key) ? Number(key) : NaN
      return n >= 1 && n <= state.count ? { type: 'pick', index: n - 1 } : null
    }
    case 'answered':
      return key === 'Enter' ? { type: 'next' } : null
    case 'self-hidden':
      return key === ' ' ? { type: 'reveal' } : null
    case 'self-revealed':
      if (key === 'ArrowLeft') return { type: 'remembered' }
      if (key === 'ArrowRight') return { type: 'forgot' }
      return null
  }
}
