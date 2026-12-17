import { useState } from 'react'
import { addWords, MAX_BATCH, parseWordInput } from '../lib/words'
import type { Word } from '../lib/types'
import { errorMessage } from '../lib/errors'
import { enrichWords } from '../lib/enrich'
import SpellSuggestion from './SpellSuggestion'

interface Props {
  words: Word[]
  onAdded: (added: Word[]) => void
  onUpdated: (w: Word) => void
  onDeleted: (id: string) => void
}

export default function Register({ words, onAdded, onUpdated, onDeleted }: Props) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [enriching, setEnriching] = useState(false)
  const [enrichError, setEnrichError] = useState<string | null>(null)
  // 直前に登録した語（つづりの候補を表示する対象）
  const [recentIds, setRecentIds] = useState<Set<string>>(new Set())
  const [fixMessage, setFixMessage] = useState<string | null>(null)
  const suggested = words.filter((w) => recentIds.has(w.id) && w.suggestion)

  const parsed = parseWordInput(text)
  const tooMany = parsed.length > MAX_BATCH

  async function submit() {
    if (parsed.length === 0 || tooMany) return
    setBusy(true)
    setError(null)
    setMessage(null)
    setEnrichError(null)
    setFixMessage(null)
    let added: Word[] = []
    try {
      const result = await addWords(parsed, words)
      added = result.added
      const skipped = result.skipped
      onAdded(added)
      setRecentIds(new Set(added.map((w) => w.id)))
      setText('')
      setMessage(
        `${added.length}語を登録しました` +
          (skipped.length ? `（登録済みのため ${skipped.length}語をスキップ: ${skipped.join(', ')}）` : ''),
      )
    } catch (e) {
      setError(errorMessage(e))
      return
    } finally {
      setBusy(false)
    }
    if (added.length > 0) await enrich(added)
  }

  // 単語の登録とは別に、品詞・意味・例文を自動生成する（失敗しても単語は残る）
  async function enrich(targets: Word[]) {
    setEnriching(true)
    try {
      for (const w of await enrichWords(targets)) onUpdated(w)
    } catch (e) {
      setEnrichError(errorMessage(e))
    } finally {
      setEnriching(false)
    }
  }

  return (
    <section className="register stack">
      <h2>単語を登録</h2>
      <textarea
        rows={8}
        placeholder={'1行に1語（カンマ区切りも可）\nubiquitous\nmitigate, plausible'}
        value={text}
        onChange={(e) => setText(e.target.value)}
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
      />
      {/* スマホではキーボードの上に固定表示する */}
      <div className="row register-actions">
        <span className={tooMany ? 'error small' : 'muted small'}>
          {parsed.length} / {MAX_BATCH}語{tooMany && '（一度に登録できるのは40語までです）'}
        </span>
        <button className="primary" onClick={submit} disabled={busy || parsed.length === 0 || tooMany}>
          {busy ? '登録中…' : '登録'}
        </button>
      </div>
      {message && <p className="ok">{message}</p>}
      {enriching && <p className="muted">意味・例文を生成中…</p>}
      {enrichError && (
        <p className="error">
          意味・例文の生成に失敗しました: {enrichError}
          <br />
          単語は登録済みです。一覧の「生成」ボタンで再試行できます。
        </p>
      )}
      {suggested.length > 0 && (
        <div className="suggest-panel stack">
          <p className="small">つづりが違うかもしれません（タップで訂正し、意味・例文を作り直します）</p>
          <ul className="suggest-list">
            {suggested.map((w) => (
              <li key={w.id}>
                <strong className="en">{w.word}</strong>
                <SpellSuggestion word={w} words={words} onUpdated={onUpdated} onDeleted={onDeleted} onDone={setFixMessage} />
              </li>
            ))}
          </ul>
        </div>
      )}
      {fixMessage && <p className="ok small">{fixMessage}</p>}
      {error && <p className="error">登録に失敗しました: {error}</p>}
    </section>
  )
}
