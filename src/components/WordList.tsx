import { useMemo, useState } from 'react'
import { deleteWord, updateWord } from '../lib/words'
import { errorMessage } from '../lib/errors'
import { localToday } from '../lib/date'
import { isDue } from '../lib/srs'
import type { Word } from '../lib/types'
import { levelLabel } from './levels'
import Highlight from './Highlight'
import SpeakButton from './SpeakButton'
import SwipeRow from './SwipeRow'
import SpellSuggestion from './SpellSuggestion'
import { enrichWords, needsEnrich } from '../lib/enrich'
import { MAX_BATCH } from '../lib/words'

interface Props {
  words: Word[]
  onUpdated: (w: Word) => void
  onDeleted: (id: string) => void
  /** cards: スマホ（1行ずつカード・左スワイプで削除） / table: PC */
  layout: 'cards' | 'table'
}

type Filter = 'all' | 'due' | 'mastered' | `${number}`

/** 単語が出てきた文（ショートカットから登録したときに保存される） */
function contextLines(w: Word) {
  const list = w.contexts ?? []
  if (list.length === 0) return null
  return (
    <div className="contexts">
      <span className="muted small block">出てきた文</span>
      {list.map((c) => (
        <p key={c} className="en small">
          <Highlight text={c} word={w.word} />
        </p>
      ))}
    </div>
  )
}

export default function WordList({ words, onUpdated, onDeleted, layout }: Props) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [draft, setDraft] = useState({ pos: '', meaning: '' })
  const [error, setError] = useState<string | null>(null)
  const [enrichingIds, setEnrichingIds] = useState<Set<string>>(new Set())
  const today = localToday()

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    return words.filter((w) => {
      if (q && !w.word.toLowerCase().includes(q) && !(w.meaning ?? '').includes(q)) return false
      if (filter === 'all') return true
      if (filter === 'due') return isDue(w, today)
      if (filter === 'mastered') return w.mastered
      return !w.mastered && w.level === Number(filter)
    })
  }, [words, query, filter, today])

  function startEdit(w: Word) {
    setEditingId(w.id)
    setDraft({ pos: w.pos ?? '', meaning: w.meaning ?? '' })
  }

  async function saveEdit(w: Word) {
    setError(null)
    try {
      onUpdated(
        await updateWord(w.id, {
          pos: draft.pos.trim() || null,
          meaning: draft.meaning.trim() || null,
        }),
      )
      setEditingId(null)
    } catch (e) {
      setError(errorMessage(e))
    }
  }

  const pending = useMemo(() => words.filter(needsEnrich), [words])

  async function enrich(targets: Word[]) {
    const ids = targets.map((w) => w.id)
    setError(null)
    setEnrichingIds((s) => new Set([...s, ...ids]))
    try {
      for (const w of await enrichWords(targets)) onUpdated(w)
    } catch (e) {
      setError(`生成に失敗しました: ${errorMessage(e)}`)
    } finally {
      setEnrichingIds((s) => new Set([...s].filter((id) => !ids.includes(id))))
    }
  }

  async function remove(w: Word) {
    if (!confirm(`「${w.word}」を削除しますか？`)) return
    setError(null)
    try {
      await deleteWord(w.id)
      onDeleted(w.id)
    } catch (e) {
      setError(errorMessage(e))
    }
  }

  const enrichButton = (w: Word) =>
    needsEnrich(w) && (
      <button onClick={() => enrich([w])} disabled={enrichingIds.has(w.id)}>
        {enrichingIds.has(w.id) ? '生成中…' : '生成'}
      </button>
    )

  const editFields = (
    <>
      <input
        className="pos-input"
        placeholder="品詞"
        aria-label="品詞"
        value={draft.pos}
        onChange={(e) => setDraft({ ...draft, pos: e.target.value })}
      />
      <input
        placeholder="意味（読点区切りで最大2つ）"
        aria-label="意味"
        value={draft.meaning}
        onChange={(e) => setDraft({ ...draft, meaning: e.target.value })}
      />
    </>
  )

  const suggestion = (w: Word) => (
    <SpellSuggestion word={w} words={words} onUpdated={onUpdated} onDeleted={onDeleted} />
  )

  const stageOf = (w: Word) => (w.mastered ? '習得' : levelLabel(w.level))

  return (
    <section className="stack">
      <h2>単語一覧（{words.length}語）</h2>
      <div className="row">
        <input type="search" placeholder="検索" value={query} onChange={(e) => setQuery(e.target.value)} />
        <select value={filter} onChange={(e) => setFilter(e.target.value as Filter)} aria-label="段階で絞り込み">
          <option value="all">すべて</option>
          <option value="due">今日の出題</option>
          {[0, 1, 2, 3, 4, 5].map((l) => (
            <option key={l} value={String(l)}>
              {levelLabel(l)}
            </option>
          ))}
          <option value="mastered">習得</option>
        </select>
      </div>
      {pending.length > 0 && (
        <div className="row">
          <span className="muted small">意味・例文が未生成: {pending.length}語</span>
          <button
            onClick={() => enrich(pending.filter((w) => !enrichingIds.has(w.id)).slice(0, MAX_BATCH))}
            disabled={pending.every((w) => enrichingIds.has(w.id))}
          >
            {pending.length > MAX_BATCH ? `${MAX_BATCH}語ずつ生成` : 'まとめて生成'}
          </button>
        </div>
      )}
      {error && <p className="error">{error}</p>}
      {shown.length === 0 && <p className="muted">該当する単語はありません</p>}
      {layout === 'cards' && shown.length > 0 && (
        <>
          <p className="muted small">左にスワイプで削除</p>
          <ul className="word-list">
            {shown.map((w) => (
              <li key={w.id}>
                <SwipeRow onSwipe={() => remove(w)} disabled={editingId === w.id}>
                  <div className="word-card">
                    <div className="word-card-head">
                      <span className="word-title">
                        <strong className="en">{w.word}</strong>
                        <SpeakButton text={w.word} kind="word" />
                      </span>
                      <span className="badge">{stageOf(w)}</span>
                    </div>
                    {suggestion(w)}
                    {editingId === w.id ? (
                      <div className="stack">
                        <div className="row">{editFields}</div>
                        <div className="row">
                          <button className="danger" onClick={() => remove(w)}>
                            削除
                          </button>
                          <span className="row">
                            <button onClick={() => setEditingId(null)}>キャンセル</button>
                            <button className="primary" onClick={() => saveEdit(w)}>
                              保存
                            </button>
                          </span>
                        </div>
                      </div>
                    ) : (
                      <>
                        <p>
                          {w.pos && <span className="pos">{w.pos}</span>}
                          {w.meaning ?? <span className="muted">（意味未登録）</span>}
                        </p>
                        {w.example && (
                          <p className="en small">
                            <Highlight text={w.example} word={w.word} />
                          </p>
                        )}
                        {w.example_ja && <p className="muted small">{w.example_ja}</p>}
                        {contextLines(w)}
                        <div className="row">
                          <span className="muted small">
                            次回 {w.mastered ? '—' : (w.due ?? '—')} ・ 正 {w.right_count} / 誤 {w.wrong_count}
                          </span>
                          <span className="row">
                            {enrichButton(w)}
                            <button onClick={() => startEdit(w)}>編集</button>
                          </span>
                        </div>
                      </>
                    )}
                  </div>
                </SwipeRow>
              </li>
            ))}
          </ul>
        </>
      )}
      {layout === 'table' && shown.length > 0 && (
        <div className="table-wrap">
          <table className="word-table">
            <thead>
              <tr>
                <th>単語</th>
                <th>品詞</th>
                <th>意味・例文</th>
                <th>段階</th>
                <th>次回</th>
                <th>正 / 誤</th>
                <th aria-label="操作" />
              </tr>
            </thead>
            <tbody>
              {shown.map((w) =>
                editingId === w.id ? (
                  <tr key={w.id} className="editing">
                    <td className="en word-cell">{w.word}</td>
                    <td colSpan={2}>
                      <div className="row">{editFields}</div>
                    </td>
                    <td colSpan={3} />
                    <td className="actions">
                      <button className="primary" onClick={() => saveEdit(w)}>
                        保存
                      </button>
                      <button onClick={() => setEditingId(null)}>キャンセル</button>
                    </td>
                  </tr>
                ) : (
                  <tr key={w.id}>
                    <td className="word-cell">
                      <span className="word-title">
                        <strong className="en">{w.word}</strong>
                        <SpeakButton text={w.word} kind="word" />
                      </span>
                      {suggestion(w)}
                    </td>
                    <td>{w.pos && <span className="pos">{w.pos}</span>}</td>
                    <td>
                      <div>{w.meaning ?? <span className="muted">（意味未登録）</span>}</div>
                      {w.example && (
                        <div className="en small muted-en">
                          <Highlight text={w.example} word={w.word} />
                        </div>
                      )}
                      {contextLines(w)}
                    </td>
                    <td className="nowrap">
                      <span className="badge">{stageOf(w)}</span>
                    </td>
                    <td className="nowrap small">{w.mastered ? '—' : (w.due ?? '—')}</td>
                    <td className="nowrap small">
                      {w.right_count} / {w.wrong_count}
                    </td>
                    <td className="actions">
                      {enrichButton(w)}
                      <button onClick={() => startEdit(w)}>編集</button>
                      <button className="danger" onClick={() => remove(w)}>
                        削除
                      </button>
                    </td>
                  </tr>
                ),
              )}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
