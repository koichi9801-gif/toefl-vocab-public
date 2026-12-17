import { useEffect, useMemo, useRef, useState } from 'react'
import { localToday } from '../lib/date'
import { applyAnswer, isDue, shuffle } from '../lib/srs'
import { updateWord } from '../lib/words'
import { errorMessage } from '../lib/errors'
import type { Word } from '../lib/types'
import type { QuizKeyState } from '../lib/quizKeys'
import { applyPracticeAnswer, pickPractice, type PracticeMode } from '../lib/practice'

export type Question = { kind: 'choice'; choices: string[] } | { kind: 'self' }

export type Phase =
  | { name: 'idle' }
  | { name: 'asking'; question: Question; revealed: boolean }
  | { name: 'answered'; correct: boolean; picked: string | null; question: Question }
  | { name: 'done' }

/** 4択が作れるなら選択肢を返す。作れなければ自己採点 */
function buildQuestion(target: Word, all: Word[]): Question {
  const answer = target.meaning?.trim()
  if (!answer) return { kind: 'self' }
  const others = [
    ...new Set(
      all
        .filter((w) => w.id !== target.id)
        .map((w) => w.meaning?.trim())
        .filter((m): m is string => !!m && m !== answer),
    ),
  ]
  if (others.length < 3) return { kind: 'self' }
  return { kind: 'choice', choices: shuffle([answer, ...shuffle(others).slice(0, 3)]) }
}

export function keyStateOf(phase: Phase): QuizKeyState {
  switch (phase.name) {
    case 'asking':
      if (phase.question.kind === 'choice') return { mode: 'choice', count: phase.question.choices.length }
      return { mode: phase.revealed ? 'self-revealed' : 'self-hidden' }
    case 'answered':
      return { mode: 'answered' }
    default:
      return { mode: 'idle' }
  }
}

export function useQuiz(words: Word[], onUpdated: (w: Word) => void) {
  const [queue, setQueueState] = useState<string[]>([])
  const [phase, setPhaseState] = useState<Phase>({ name: 'idle' })
  const [stats, setStats] = useState({ right: 0, wrong: 0 })
  const [total, setTotal] = useState(0)
  /** 追加のテスト（練習）中ならその種類。null は今日の出題 */
  const [practice, setPractice] = useState<PracticeMode | null>(null)
  const practiceRef = useRef<PracticeMode | null>(null)
  /** 出題のたびに増える（同じ単語が続けて出ても自動読み上げできるように） */
  const [seq, setSeq] = useState(0)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // キー操作とクリックが同じタイミングで来ても二重に進まないよう、最新の状態を ref でも持つ
  const phaseRef = useRef(phase)
  const queueRef = useRef(queue)
  const busyRef = useRef(false)
  const setPhase = (p: Phase) => {
    phaseRef.current = p
    setPhaseState(p)
  }
  const setQueue = (q: string[]) => {
    queueRef.current = q
    setQueueState(q)
  }

  const today = localToday()
  const byId = useMemo(() => new Map(words.map((w) => [w.id, w])), [words])
  const dueCount = useMemo(() => words.filter((w) => isDue(w, today)).length, [words, today])
  const current = queue.length > 0 ? byId.get(queue[0]) : undefined
  const active = phase.name === 'asking' || phase.name === 'answered'

  function ask(nextQueue: string[]) {
    setQueue(nextQueue)
    const target = nextQueue.length > 0 ? byId.get(nextQueue[0]) : undefined
    if (!target) {
      setPhase({ name: 'done' })
      return
    }
    setPhase({ name: 'asking', question: buildQuestion(target, words), revealed: false })
    setSeq((s) => s + 1)
  }

  // クイズ中に単語が削除された（PCの一覧から消した等）ら、その単語を飛ばす
  useEffect(() => {
    if (!active) return
    const q = queueRef.current
    if (q.length > 0 && !byId.has(q[0])) ask(q.filter((id) => byId.has(id)))
  }, [byId, active])

  /** mode を渡すと追加のテスト（練習）、省略すると今日の出題 */
  function start(mode: PracticeMode | null = null) {
    const ids = mode ? pickPractice(words, mode, today) : shuffle(words.filter((w) => isDue(w, today)).map((w) => w.id))
    practiceRef.current = mode
    setPractice(mode)
    setStats({ right: 0, wrong: 0 })
    setTotal(ids.length)
    setError(null)
    ask(ids)
  }

  function quit() {
    setPhase({ name: 'idle' })
    setQueue([])
  }

  function advance(lastCorrect: boolean) {
    const [head, ...rest] = queueRef.current
    // 不正解はその回の最後にもう一度出題する
    ask(lastCorrect ? rest : [...rest, head])
  }

  async function answer(correct: boolean, picked: string | null) {
    const p = phaseRef.current
    if (!current || busyRef.current || p.name !== 'asking') return
    const question = p.question
    busyRef.current = true
    setSaving(true)
    setError(null)
    // 選んだ瞬間に軽い触覚フィードバック（対応端末のみ）
    if ('vibrate' in navigator) navigator.vibrate?.(correct ? 10 : [20, 40, 20])
    try {
      // 練習は不正解のときだけ記録する（正解なら書き込まない）
      const patch = practiceRef.current
        ? applyPracticeAnswer(current, correct, localToday())
        : applyAnswer(current, correct, localToday())
      if (patch) onUpdated(await updateWord(current.id, patch))
      setStats((s) => (correct ? { ...s, right: s.right + 1 } : { ...s, wrong: s.wrong + 1 }))
      if (question.kind === 'self') {
        // 自己採点は答えを見た時点で解説が出ているので、そのまま次へ
        advance(correct)
      } else {
        setPhase({ name: 'answered', correct, picked, question })
      }
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      busyRef.current = false
      setSaving(false)
    }
  }

  /** 4択で選ぶ（index は表示順） */
  function pick(index: number) {
    const p = phaseRef.current
    if (p.name !== 'asking' || p.question.kind !== 'choice' || !current) return
    const choice = p.question.choices[index]
    if (choice === undefined) return
    answer(choice === current.meaning?.trim(), choice)
  }

  function dunno() {
    answer(false, null)
  }

  function reveal() {
    const p = phaseRef.current
    if (p.name !== 'asking' || p.question.kind !== 'self' || p.revealed) return
    setPhase({ ...p, revealed: true })
  }

  /** 自己採点: 覚えてた / 忘れてた */
  function grade(remembered: boolean) {
    const p = phaseRef.current
    if (p.name !== 'asking' || p.question.kind !== 'self' || !p.revealed) return
    answer(remembered, null)
  }

  function next() {
    const p = phaseRef.current
    if (p.name !== 'answered') return
    advance(p.correct)
  }

  return {
    phase,
    current,
    active,
    remaining: queue.length,
    total,
    stats,
    seq,
    practice,
    saving,
    error,
    dueCount,
    start,
    quit,
    pick,
    dunno,
    reveal,
    grade,
    next,
  }
}
