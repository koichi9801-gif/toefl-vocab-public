import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { passkeyErrorMessage, passkeySupported } from '../lib/passkey'

export default function Login() {
  const [email, setEmail] = useState('')
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [passkeyBusy, setPasskeyBusy] = useState(false)

  // 成功すれば App の onAuthStateChange が画面を切り替える
  async function signInWithPasskey() {
    setPasskeyBusy(true)
    setError(null)
    const { error } = await supabase.auth.signInWithPasskey()
    setPasskeyBusy(false)
    if (error) setError(passkeyErrorMessage(error))
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    setSending(true)
    setError(null)
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: window.location.origin },
    })
    setSending(false)
    if (error) setError(error.message)
    else setSent(true)
  }

  return (
    <main className="center">
      <h1 className="brand">TOEFL単語帳</h1>
      {sent ? (
        <p>
          <strong>{email}</strong> にログイン用のリンクを送りました。メールのリンクを開いてください。
        </p>
      ) : (
        <form onSubmit={submit} className="stack">
          <label htmlFor="email">メールアドレス</label>
          <input
            id="email"
            type="email"
            autoComplete="username webauthn"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <button className="primary" disabled={sending}>
            {sending ? '送信中…' : 'ログインリンクを送る'}
          </button>
          {passkeySupported && (
            <>
              <p className="muted small center-text">または</p>
              <button type="button" onClick={signInWithPasskey} disabled={passkeyBusy}>
                {passkeyBusy ? '確認中…' : 'パスキーでログイン'}
              </button>
              <p className="muted small">
                ホーム画面に追加したアプリでは、Safari でログインして「設定」から登録したパスキーを使います
              </p>
            </>
          )}
          {error && <p className="error">{error}</p>}
        </form>
      )}
    </main>
  )
}
