import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { passkeyErrorMessage, passkeySupported } from '../lib/passkey'

type Passkey = { id: string; friendly_name?: string; created_at: string; last_used_at?: string }

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('ja-JP')
}

/** 設定画面の「パスキー」欄。登録・一覧・削除 */
export default function PasskeySettings() {
  const [passkeys, setPasskeys] = useState<Passkey[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const load = useCallback(async () => {
    const { data, error } = await supabase.auth.passkey.list()
    if (error) setError(passkeyErrorMessage(error))
    else setPasskeys(data ?? [])
  }, [])

  useEffect(() => {
    if (passkeySupported) load()
  }, [load])

  if (!passkeySupported) return null

  async function register() {
    setBusy(true)
    setError(null)
    setNotice(null)
    const { error } = await supabase.auth.registerPasskey()
    setBusy(false)
    if (error) {
      setError(passkeyErrorMessage(error))
      return
    }
    setNotice('登録しました。ホーム画面のアプリでも「パスキーでログイン」が使えます')
    load()
  }

  async function remove(p: Passkey) {
    if (!confirm(`パスキー「${p.friendly_name ?? formatDate(p.created_at)}」を削除しますか？`)) return
    setError(null)
    const { error } = await supabase.auth.passkey.delete({ passkeyId: p.id })
    if (error) setError(passkeyErrorMessage(error))
    else setPasskeys((ps) => ps?.filter((x) => x.id !== p.id) ?? null)
  }

  return (
    <div className="stack">
      <p>パスキー</p>
      <p className="muted small">
        Face ID や Touch ID でログインできます。ホーム画面に追加したアプリは Safari とログイン状態を共有しないので、ここで登録しておくとアプリからすぐ入れます。
      </p>
      {passkeys && passkeys.length > 0 && (
        <ul className="passkey-list">
          {passkeys.map((p) => (
            <li key={p.id} className="row">
              <span>
                {p.friendly_name ?? 'パスキー'}
                <span className="muted small block">
                  登録 {formatDate(p.created_at)}
                  {p.last_used_at && ` ・ 最終使用 ${formatDate(p.last_used_at)}`}
                </span>
              </span>
              <button className="danger" onClick={() => remove(p)}>
                削除
              </button>
            </li>
          ))}
        </ul>
      )}
      <div>
        <button onClick={register} disabled={busy}>
          {busy ? '登録中…' : 'この端末でパスキーを登録'}
        </button>
      </div>
      {notice && <p className="small">{notice}</p>}
      {error && <p className="error small">{error}</p>}
    </div>
  )
}
