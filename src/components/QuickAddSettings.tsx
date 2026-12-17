import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { errorMessage } from '../lib/errors'

type Status = { created_at: string; last_used_at: string | null }

const ENDPOINT = `${window.location.origin}/api/quick-add`

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('ja-JP')
}

/** 設定画面の「ショートカット用トークン」欄。発行・無効化（トークンは発行直後の1回だけ表示） */
export default function QuickAddSettings() {
  const [status, setStatus] = useState<Status | null | undefined>(undefined)
  const [token, setToken] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('quick_add_token_status')
    if (error) {
      setError(errorMessage(error))
      setStatus(null)
      return
    }
    setStatus((data as Status[] | null)?.[0] ?? null)
  }, [])

  useEffect(() => {
    load()
  }, [load])

  async function issue() {
    if (status && !confirm('再発行すると、今のトークンは使えなくなります。ショートカット側も入れ替えが必要です。続けますか？')) return
    setBusy(true)
    setError(null)
    setCopied(false)
    const { data, error } = await supabase.rpc('create_quick_add_token')
    setBusy(false)
    if (error) {
      setError(errorMessage(error))
      return
    }
    setToken(data as string)
    load()
  }

  async function revoke() {
    if (!confirm('トークンを無効化しますか？ ショートカットからは登録できなくなります。')) return
    setBusy(true)
    setError(null)
    const { error } = await supabase.rpc('revoke_quick_add_token')
    setBusy(false)
    if (error) {
      setError(errorMessage(error))
      return
    }
    setToken(null)
    load()
  }

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
    } catch {
      setError('コピーできませんでした。手で選択してコピーしてください')
    }
  }

  return (
    <div className="stack">
      <p>ショートカット用トークン</p>
      <p className="muted small">
        Apple の「ショートカット」から単語を登録するためのトークンです。このトークンでできるのは単語の登録だけです（読み出し・削除はできません）。
      </p>
      {status === undefined ? (
        <p className="muted small">読み込み中…</p>
      ) : status ? (
        <p className="small">
          発行済み（{formatDate(status.created_at)}）
          {status.last_used_at ? ` ・ 最終使用 ${formatDate(status.last_used_at)}` : ' ・ まだ使われていません'}
        </p>
      ) : (
        <p className="muted small">未発行</p>
      )}
      {token && (
        <div className="stack">
          <p className="small">この画面を離れると二度と表示されません。今コピーしてショートカットに貼り付けてください。</p>
          <input readOnly value={token} onFocus={(e) => e.currentTarget.select()} aria-label="トークン" />
          <div>
            <button onClick={() => copy(token)}>{copied ? 'コピーしました' : 'トークンをコピー'}</button>
          </div>
          <p className="muted small block">送信先: {ENDPOINT}</p>
        </div>
      )}
      <div className="row">
        <button onClick={issue} disabled={busy}>
          {status ? 'トークンを再発行' : 'トークンを発行'}
        </button>
        {status && (
          <button className="danger" onClick={revoke} disabled={busy}>
            無効化
          </button>
        )}
      </div>
      {error && <p className="error small">{error}</p>}
    </div>
  )
}
