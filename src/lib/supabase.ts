import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const supabaseConfigured = Boolean(url && key)

export const supabase = createClient(url ?? 'http://localhost', key ?? 'missing-key', {
  // パスキーでのログイン（Supabase では実験的機能）。ホーム画面のアプリは Safari とログイン状態を
  // 共有しないので、Safari で登録したパスキー（iCloud キーチェーン）でログインする
  auth: { experimental: { passkey: true } },
})
