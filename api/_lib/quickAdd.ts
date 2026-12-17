// /api/quick-add の本体。Apple ショートカットから { word, context? } を受けて単語を登録する。
// 認証は設定画面で発行した個人トークン（Authorization: Bearer tv_...）。
// トークンでできるのは Postgres の quick_add_* 関数（登録）だけ。読み出し・削除はできない。
import { createClient } from '@supabase/supabase-js'
import { generate } from './enrich.js'
import { isAllowedEmail, json } from './http.js'

const MAX_WORD_LENGTH = 100
const MAX_CONTEXT_LENGTH = 500
const RATE_LIMITED = '回数制限に達しました。1分ほど待ってからやり直してください'

interface Reply {
  ok: boolean
  message: string
  word?: string
  status?: 'added' | 'exists'
}

function reply(httpStatus: number, body: Reply): Response {
  return json(httpStatus, body)
}
const fail = (httpStatus: number, message: string) => reply(httpStatus, { ok: false, message })

/** 前後の空白・記号を取り除き、小文字にそろえる。単語として使えなければ null */
export function cleanWord(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const w = raw
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')
    .replace(/\s+/g, ' ')
  if (!w || w.length > MAX_WORD_LENGTH || !/\p{L}/u.test(w)) return null
  // 文頭の大文字（Moreover）は小文字に。DNA や iPhone のような語はそのまま
  return /^\p{Lu}[^\p{Lu}]*$/u.test(w) ? w.toLowerCase() : w
}

export function cleanContext(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const c = raw.replace(/\s+/g, ' ').trim().slice(0, MAX_CONTEXT_LENGTH)
  return c || null
}

export function bearerToken(request: Request): string | null {
  const t = (request.headers.get('authorization') ?? '').match(/^Bearer\s+(tv_[A-Za-z0-9_-]{20,})$/i)?.[1]
  return t ?? null
}

export async function handleQuickAdd(request: Request): Promise<Response> {
  if (request.method !== 'POST') return fail(405, 'POST で呼び出してください')

  const token = bearerToken(request)
  if (!token) return fail(401, 'トークンがありません。設定画面で発行したトークンを指定してください')

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return fail(400, '本文が JSON ではありません')
  }
  const obj = body && typeof body === 'object' ? (body as Record<string, unknown>) : {}
  const word = cleanWord(obj.word)
  if (!word) return fail(400, '単語を読み取れませんでした')
  const context = cleanContext(obj.context)

  const url = process.env.VITE_SUPABASE_URL
  const anonKey = process.env.VITE_SUPABASE_ANON_KEY
  if (!url || !anonKey) return fail(500, 'サーバーに Supabase の設定がありません')
  const supabase = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } })

  const auth = await supabase.rpc('quick_add_auth', { p_token: token })
  if (auth.error) {
    console.error('quick_add_auth failed', auth.error.message)
    return fail(500, 'トークンの確認に失敗しました')
  }
  const a = auth.data as { ok: boolean; reason?: string; email?: string }
  if (!a.ok) {
    return a.reason === 'rate_limited'
      ? fail(429, RATE_LIMITED)
      : fail(401, 'トークンが無効です。設定画面で発行し直してください')
  }
  // 生成（有料）の前に本人かどうかを確かめる
  if (!isAllowedEmail(a.email)) return fail(403, 'このアカウントでは利用できません')

  const added = await supabase.rpc('quick_add_word', { p_token: token, p_word: word, p_context: context })
  if (added.error) {
    console.error('quick_add_word failed', added.error.message)
    return fail(500, '登録に失敗しました')
  }
  const { status, id, word: stored } = added.data as {
    status: 'added' | 'exists' | 'rate_limited'
    id: string
    word: string
  }
  if (status === 'rate_limited') return fail(429, RATE_LIMITED)
  if (status === 'exists') {
    return reply(200, {
      ok: true,
      status,
      word: stored,
      message: `${stored}は登録済みです${context ? '（出てきた文を追加しました）' : ''}`,
    })
  }

  if (!process.env.ANTHROPIC_API_KEY) {
    return reply(200, { ok: true, status, word, message: `${word}を登録しました（意味の生成は未設定）` })
  }
  try {
    const [card] = await generate([word])
    const saved = await supabase.rpc('quick_add_card', {
      p_token: token,
      p_id: id,
      p_card: {
        pos: card.pos,
        meaning: card.meaning,
        example: card.example,
        example_ja: card.exampleJa,
        suggestion: card.suggestion,
      },
    })
    if (saved.error) throw new Error(saved.error.message)
    return reply(200, { ok: true, status, word, message: `${word}を登録しました` })
  } catch (e) {
    console.error('quick-add enrich failed', e)
    return reply(200, {
      ok: true,
      status,
      word,
      message: `${word}を登録しました（意味の生成に失敗。一覧の「生成」で再試行できます）`,
    })
  }
}
