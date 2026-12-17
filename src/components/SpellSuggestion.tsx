import { useState } from 'react'
import { correctSpelling, dismissSuggestion, findDuplicate } from '../lib/enrich'
import { deleteWord } from '../lib/words'
import { errorMessage } from '../lib/errors'
import type { Word } from '../lib/types'

interface Props {
  word: Word
  /** 登録済みの全単語（訂正先が既にあるかの確認用） */
  words: Word[]
  onUpdated: (w: Word) => void
  onDeleted: (id: string) => void
  /** 訂正・削除が終わったときの一言（登録画面で表示する） */
  onDone?: (message: string) => void
}

/** 「もしかして: ○○？」。タップで訂正して意味・例文を作り直す。自動では書き換えない */
export default function SpellSuggestion({ word, words, onUpdated, onDeleted, onDone }: Props) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const to = word.suggestion?.trim()
  if (!to) return null

  async function apply() {
    setError(null)
    const dup = findDuplicate(word, words)
    if (dup) {
      // 正しいつづりの単語は登録済み: 間違ったほうを消すかどうかだけ聞く
      if (!confirm(`「${dup.word}」は登録済みです。「${word.word}」を削除しますか？`)) return
      setBusy(true)
      try {
        await deleteWord(word.id)
        onDeleted(word.id)
        onDone?.(`「${word.word}」を削除しました（「${dup.word}」は登録済み）`)
      } catch (e) {
        setError(errorMessage(e))
        setBusy(false)
      }
      return
    }
    setBusy(true)
    try {
      const { word: fixed, enrichError } = await correctSpelling(word)
      onUpdated(fixed)
      onDone?.(
        `「${word.word}」を「${fixed.word}」に訂正しました` +
          (enrichError ? `（意味・例文の生成に失敗: ${enrichError}。一覧の「生成」で再試行できます）` : ''),
      )
    } catch (e) {
      setError(`訂正できませんでした: ${errorMessage(e)}`)
      setBusy(false)
    }
  }

  async function keep() {
    setError(null)
    setBusy(true)
    try {
      onUpdated(await dismissSuggestion(word))
    } catch (e) {
      setError(errorMessage(e))
      setBusy(false)
    }
  }

  return (
    <div className="suggest">
      <button className="suggest-apply" onClick={apply} disabled={busy}>
        {busy ? (
          '訂正中…'
        ) : (
          <>
            もしかして: <strong className="en">{to}</strong>？
          </>
        )}
      </button>
      <button className="link small" onClick={keep} disabled={busy}>
        このまま
      </button>
      {error && <p className="error small">{error}</p>}
    </div>
  )
}
