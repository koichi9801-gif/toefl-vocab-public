// API 関数の共通部分: JSON レスポンスと Supabase セッションの検証
import { createClient } from '@supabase/supabase-js'

export function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  })
}

export function errorResponse(status: number, message: string): Response {
  return json(status, { error: message })
}

/** ALLOWED_EMAILS に入っているか（空なら誰でも可） */
export function isAllowedEmail(email: string | null | undefined): boolean {
  const allowed = (process.env.ALLOWED_EMAILS ?? '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)
  return allowed.length === 0 || allowed.includes((email ?? '').toLowerCase())
}

export interface AuthedUser {
  userId: string
  token: string
}

/** Supabase のアクセストークンを検証する。問題があればエラーレスポンスを返す */
export async function authorize(request: Request): Promise<AuthedUser | Response> {
  const header = request.headers.get('authorization') ?? ''
  const token = header.match(/^Bearer\s+(.+)$/i)?.[1]
  if (!token) return errorResponse(401, 'ログインが必要です')

  const url = process.env.VITE_SUPABASE_URL
  const anonKey = process.env.VITE_SUPABASE_ANON_KEY
  if (!url || !anonKey) return errorResponse(500, 'サーバーに Supabase の設定がありません')

  const supabase = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data, error } = await supabase.auth.getUser(token)
  if (error || !data.user) return errorResponse(401, 'セッションが無効です。ログインし直してください')

  if (!isAllowedEmail(data.user.email)) return errorResponse(403, 'このアカウントでは利用できません')
  return { userId: data.user.id, token }
}
