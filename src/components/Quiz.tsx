import { useEffect, useMemo, useRef } from 'react'
import type { Word } from '../lib/types'
import { keyToAction } from '../lib/quizKeys'
import { prefetchAudio, pronounce, unlockAudio } from '../lib/pronounce'
import { useAutoSpeak } from '../lib/prefs'
import { keyStateOf, useQuiz } from './useQuiz'
import { localToday } from '../lib/date'
import { PRACTICE_MODES, PRACTICE_SIZE, practiceCandidates, type PracticeMode } from '../lib/practice'
import Highlight from './Highlight'
import SpeakButton from './SpeakButton'

interface Props {
  words: Word[]
  onUpdated: (w: Word) => void
  /** fullscreen: スマホ（出題中は全画面・結果は下からのシート） / inline: PC（左カラム内） */
  variant: 'fullscreen' | 'inline'
  /** キーボード操作（PC） */
  keyboard?: boolean
}

const IGNORE_KEYS_IN = 'input, textarea, select, [contenteditable=""], [contenteditable="true"]'

export default function Quiz({ words, onUpdated, variant, keyboard = false }: Props) {
  const q = useQuiz(words, onUpdated)
  const [autoSpeak] = useAutoSpeak()
  const { phase, current } = q
  const fullscreen = variant === 'fullscreen'

  // 出題時の自動読み上げ（出題ごとに1回。設定を切り替えただけでは鳴らさない）。
  // 自動読み上げしないときも、スピーカーを押してすぐ鳴るよう音声を先に取っておく
  const questionWord = useRef<string | null>(null)
  questionWord.current = phase.name === 'asking' && current ? current.word : null
  const autoSpeakRef = useRef(autoSpeak)
  autoSpeakRef.current = autoSpeak
  useEffect(() => {
    const word = questionWord.current
    if (!word) return
    if (autoSpeakRef.current) void pronounce(word, 'word')
    else prefetchAudio(word, 'word')
  }, [q.seq])

  // 答えを表示したら例文の音声も取っておく
  const showDetails = phase.name === 'answered' || (phase.name === 'asking' && phase.revealed)
  const example = showDetails ? current?.example : null
  useEffect(() => prefetchAudio(example, 'example'), [example])

  // 全画面クイズ中は背面をスクロールさせない
  useEffect(() => {
    if (!fullscreen || !q.active) return
    document.body.classList.add('no-scroll')
    return () => document.body.classList.remove('no-scroll')
  }, [fullscreen, q.active])

  // キーボード操作。最新の状態を使うためハンドラは毎回差し替える
  const onKey = useRef<(e: KeyboardEvent) => void>(() => {})
  onKey.current = (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing || e.repeat) return
    if (e.target instanceof Element && e.target.closest(IGNORE_KEYS_IN)) return
    const action = keyToAction(e.key, keyStateOf(phase))
    if (!action) return
    e.preventDefault()
    switch (action.type) {
      case 'pick':
        return q.pick(action.index)
      case 'next':
        return q.next()
      case 'speak':
        return current && void pronounce(current.word, 'word')
      case 'reveal':
        return q.reveal()
      case 'remembered':
        return q.grade(true)
      case 'forgot':
        return q.grade(false)
    }
  }
  useEffect(() => {
    if (!keyboard) return
    const h = (e: KeyboardEvent) => onKey.current(e)
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [keyboard])

  function start(mode: PracticeMode | null = null) {
    unlockAudio() // iOS はタップの中で一度再生しないと、自動読み上げの音が出ない
    q.start(mode)
  }

  const today = localToday()
  const practiceCounts = useMemo(
    () =>
      Object.fromEntries(
        PRACTICE_MODES.map(({ mode }) => [mode, Math.min(practiceCandidates(words, mode, today).length, PRACTICE_SIZE)]),
      ) as Record<PracticeMode, number>,
    [words, today],
  )

  if (!q.active) {
    return (
      <section className="quiz-start stack center-text">
        {phase.name === 'done' && (
          <p className="ok">
            {q.practice ? '練習おわり！' : 'おつかれさまでした！'} 正解 {q.stats.right} ・ 不正解 {q.stats.wrong}
          </p>
        )}
        <p className="big-number">{q.dueCount}</p>
        <p className="muted">今日の残り</p>
        <button className="primary big" onClick={() => start()} disabled={q.dueCount === 0}>
          {q.dueCount === 0 ? '今日の分は終わりました' : 'クイズを始める'}
        </button>

        <div className="practice stack">
          <h3>もう一度テスト</h3>
          <p className="muted small">
            何度でもできます（最大{PRACTICE_SIZE}語）。間違えた単語だけ、段階が最初に戻って今日の出題に入ります。
          </p>
          <div className="practice-options">
            {PRACTICE_MODES.map(({ mode, label }) => (
              <button key={mode} onClick={() => start(mode)} disabled={practiceCounts[mode] === 0}>
                <span>{label}</span>
                <span className="muted small">{practiceCounts[mode]}語</span>
              </button>
            ))}
          </div>
        </div>
      </section>
    )
  }

  if (!current) return null
  const answeredCount = q.total - q.remaining
  const isSelf = phase.name === 'asking' && phase.question.kind === 'self'

  const details = showDetails && (
    <div className={fullscreen ? 'result sheet' : 'result'} aria-live="polite">
      {phase.name === 'answered' && (
        <p className={phase.correct ? 'verdict ok' : 'verdict error'}>{phase.correct ? '正解！' : '不正解'}</p>
      )}
      <p className="meaning">{current.meaning ?? <span className="muted">（意味未登録）</span>}</p>
      {current.example && (
        <p className="en example with-speak">
          <span>
            <Highlight text={current.example} word={current.word} />
          </span>
          <SpeakButton text={current.example} kind="example" label="例文を読み上げる" />
        </p>
      )}
      {current.example_ja && <p className="muted">{current.example_ja}</p>}
      {q.error && <p className="error">保存に失敗しました: {q.error}</p>}
      {phase.name === 'answered' && (
        <button className="primary big" onClick={q.next}>
          次へ{keyboard && <kbd>Enter</kbd>}
        </button>
      )}
      {isSelf && (
        <div className="row">
          <button className="primary grow" disabled={q.saving} onClick={() => q.grade(true)}>
            {keyboard && <kbd>←</kbd>}覚えてた
          </button>
          <button className="danger grow" disabled={q.saving} onClick={() => q.grade(false)}>
            忘れてた{keyboard && <kbd>→</kbd>}
          </button>
        </div>
      )}
    </div>
  )

  return (
    <section className={fullscreen ? 'quiz quiz-fullscreen' : 'quiz quiz-inline'}>
      <div className="quiz-top">
        <button className="link quit" onClick={q.quit} aria-label="クイズを中断">
          {fullscreen ? '✕' : '中断'}
        </button>
        <div
          className="progress"
          role="progressbar"
          aria-label="進捗"
          aria-valuemin={0}
          aria-valuemax={q.total}
          aria-valuenow={answeredCount}
        >
          <div className="progress-fill" style={{ width: `${q.total ? (answeredCount / q.total) * 100 : 0}%` }} />
        </div>
        {q.practice && <span className="badge">練習</span>}
        <span className="muted small nowrap">残り {q.remaining}</span>
      </div>

      <div className="quiz-word">
        <span className="en">{current.word}</span>
        <span className="quiz-word-meta">
          {current.pos && <span className="pos">{current.pos}</span>}
          <SpeakButton text={current.word} kind="word" label={keyboard ? '発音を聞く (S)' : '発音を聞く'} />
        </span>
      </div>

      <div className="quiz-bottom">
        {phase.name === 'asking' && phase.question.kind === 'choice' && (
          <div className="choices">
            {phase.question.choices.map((c, i) => (
              <button key={c} className="choice" disabled={q.saving} onClick={() => q.pick(i)}>
                <span className="choice-num">{i + 1}</span>
                {c}
              </button>
            ))}
            <button className="choice dunno" disabled={q.saving} onClick={q.dunno}>
              わからない
            </button>
          </div>
        )}

        {phase.name === 'answered' && phase.question.kind === 'choice' && (
          <div className="choices">
            {phase.question.choices.map((c, i) => {
              const isAnswer = c === current.meaning?.trim()
              const cls = isAnswer ? 'choice correct' : c === phase.picked ? 'choice wrong' : 'choice'
              return (
                <div key={c} className={cls}>
                  <span className="choice-num">{i + 1}</span>
                  {c}
                </div>
              )
            })}
          </div>
        )}

        {isSelf && phase.name === 'asking' && !phase.revealed && (
          <button className="primary big" onClick={q.reveal}>
            答えを見る{keyboard && <kbd>Space</kbd>}
          </button>
        )}

        {!showDetails && q.error && <p className="error">保存に失敗しました: {q.error}</p>}
        {!fullscreen && details}
      </div>

      {fullscreen && details}

      {keyboard && (
        <p className="key-hints muted small">
          <kbd>1</kbd>〜<kbd>4</kbd> 選択 ・ <kbd>Enter</kbd> 次へ ・ <kbd>S</kbd> 発音 ・ <kbd>Space</kbd> 答え ・{' '}
          <kbd>←</kbd> 覚えてた ・ <kbd>→</kbd> 忘れてた
        </p>
      )}
    </section>
  )
}
