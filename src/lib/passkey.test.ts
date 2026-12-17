import { describe, expect, it } from 'vitest'
import { passkeyErrorMessage } from './passkey'

function err(props: Record<string, unknown>) {
  return Object.assign(new Error('raw message'), props)
}

describe('passkeyErrorMessage', () => {
  it('キャンセル（NotAllowedError を包んだもの）は表示しない', () => {
    const cause = Object.assign(new Error('cancelled'), { name: 'NotAllowedError' })
    expect(passkeyErrorMessage(err({ code: 'ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY', cause }))).toBeNull()
  })

  it('素の NotAllowedError・中断も表示しない', () => {
    expect(passkeyErrorMessage(err({ name: 'NotAllowedError' }))).toBeNull()
    expect(passkeyErrorMessage(err({ code: 'ERROR_CEREMONY_ABORTED' }))).toBeNull()
  })

  it('Supabase のエラーコードを日本語にする', () => {
    expect(passkeyErrorMessage(err({ code: 'passkey_disabled' }))).toContain('有効になっていません')
    expect(passkeyErrorMessage(err({ code: 'ERROR_INVALID_RP_ID' }))).toContain('Relying Party')
    expect(passkeyErrorMessage(err({ code: 'webauthn_credential_exists' }))).toBe('この端末のパスキーは登録済みです')
  })

  it('知らないエラーはメッセージをそのまま出す', () => {
    expect(passkeyErrorMessage(err({ code: 'something_else' }))).toBe('raw message')
    expect(passkeyErrorMessage('x')).toBe('パスキーの操作に失敗しました')
  })
})
