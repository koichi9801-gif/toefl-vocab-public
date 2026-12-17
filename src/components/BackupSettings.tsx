import { useRef, useState, type ChangeEvent } from 'react'
import { exportCsv, planImport, type ImportPlan } from '../lib/backup'
import { localToday } from '../lib/date'
import { errorMessage } from '../lib/errors'
import { importWords } from '../lib/words'
import type { Word } from '../lib/types'

interface Props {
  words: Word[]
  /** 取り込みが終わったら呼ぶ（一覧を読み直す） */
  onImported: () => void
}

/** 設定画面の「CSV」欄。Artifact 版のバックアップの取り込みと、同じ形式での書き出し */
export default function BackupSettings({ words, onImported }: Props) {
  const fileInput = useRef<HTMLInputElement>(null)
  const [plan, setPlan] = useState<(ImportPlan & { fileName: string }) | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function chooseFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = '' // 同じファイルをもう一度選べるように
    if (!file) return
    setMessage(null)
    setError(null)
    try {
      setPlan({ ...planImport(await file.text(), words), fileName: file.name })
    } catch (err) {
      setPlan(null)
      setError(errorMessage(err))
    }
  }

  async function runImport() {
    if (!plan) return
    setBusy(true)
    setError(null)
    try {
      const added = await importWords(plan.toAdd)
      const noMeaning = added.filter((w) => !w.meaning).length
      setMessage(
        `${added.length}語を取り込みました` +
          (noMeaning ? `（意味のない ${noMeaning}語は、一覧の「生成」ボタンで意味・例文を作れます）` : ''),
      )
      setPlan(null)
      onImported()
    } catch (err) {
      setError(`取り込みに失敗しました: ${errorMessage(err)}`)
    } finally {
      setBusy(false)
    }
  }

  function runExport() {
    const blob = new Blob([exportCsv(words)], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `TOEFL単語帳-${localToday()}.csv`
    document.body.append(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
  }

  return (
    <div className="stack">
      <p>CSV</p>
      <p className="muted small">
        Artifact 版のバックアップ（スプレッドシート「TOEFL単語帳 バックアップ」）を「ファイル → ダウンロード →
        カンマ区切り形式（.csv）」で保存したものを取り込めます。登録済みの単語は上書きせずスキップします。
      </p>
      <div className="row backup-actions">
        <button onClick={() => fileInput.current?.click()} disabled={busy}>
          CSVを取り込む
        </button>
        <button onClick={runExport} disabled={words.length === 0}>
          CSVを書き出す（{words.length}語）
        </button>
        <input ref={fileInput} type="file" accept=".csv,text/csv" hidden onChange={chooseFile} />
      </div>

      {plan && (
        <div className="import-preview stack">
          <p className="small">
            <strong>{plan.fileName}</strong>
          </p>
          <ul className="small">
            <li>新しく登録: {plan.toAdd.length}語</li>
            {plan.skipped.length > 0 && (
              <li>
                登録済みのためスキップ: {plan.skipped.length}語
                <span className="muted block">{plan.skipped.slice(0, 20).join(', ')}{plan.skipped.length > 20 && ' …'}</span>
              </li>
            )}
            {plan.invalidRows.length > 0 && (
              <li className="error">単語が空のため読めなかった行: {plan.invalidRows.slice(0, 20).join(', ')}{plan.invalidRows.length > 20 && ' …'}</li>
            )}
          </ul>
          <div className="row">
            <button onClick={() => setPlan(null)} disabled={busy}>
              やめる
            </button>
            <button className="primary" onClick={runImport} disabled={busy || plan.toAdd.length === 0}>
              {busy ? '取り込み中…' : `${plan.toAdd.length}語を取り込む`}
            </button>
          </div>
        </div>
      )}

      {message && <p className="ok small">{message}</p>}
      {error && <p className="error small">{error}</p>}
    </div>
  )
}
