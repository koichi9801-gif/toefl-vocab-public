/** このブラウザがパスキー（WebAuthn）に対応しているか */
export const passkeySupported = typeof window !== 'undefined' && 'PublicKeyCredential' in window

/** WebAuthn の例外の名前。Supabase は cause に元の例外を入れて包んでくる */
function domErrorName(e: unknown): string | undefined {
  if (!e || typeof e !== 'object') return undefined
  const cause = (e as { cause?: unknown }).cause
  if (cause && typeof cause === 'object' && 'name' in cause) return String((cause as { name: unknown }).name)
  return 'name' in e ? String((e as { name: unknown }).name) : undefined
}

/**
 * パスキー操作のエラーを日本語にする。
 * 利用者が Face ID などの画面を閉じただけ（キャンセル）のときは null（何も表示しない）。
 */
export function passkeyErrorMessage(e: unknown): string | null {
  const name = domErrorName(e)
  const code = e && typeof e === 'object' && 'code' in e ? String((e as { code: unknown }).code) : ''
  if (name === 'NotAllowedError' || name === 'AbortError' || code === 'ERROR_CEREMONY_ABORTED') return null
  switch (code) {
    case 'passkey_disabled':
      return 'パスキーが有効になっていません（Supabase の設定が必要です）'
    case 'ERROR_INVALID_DOMAIN':
    case 'ERROR_INVALID_RP_ID':
      return 'このアドレスではパスキーを使えません（Supabase の Relying Party の設定と違います）'
    case 'webauthn_credential_exists':
    case 'ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED':
      return 'この端末のパスキーは登録済みです'
    case 'too_many_passkeys':
      return '登録できるパスキーの数を超えています。使っていないものを削除してください'
    case 'webauthn_challenge_expired':
      return '時間切れになりました。もう一度お試しください'
    case 'webauthn_verification_failed':
      return 'パスキーを確認できませんでした。登録済みのパスキーを選んでください'
  }
  if (e instanceof Error && e.message) return e.message
  return 'パスキーの操作に失敗しました'
}
