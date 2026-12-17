// /api/enrich の本体。Vercel の関数（api/enrich.ts）と Vite の開発サーバー（vite.config.ts）の両方から使う。
// ANTHROPIC_API_KEY はここ（サーバー側）でしか読まない。
import Anthropic from '@anthropic-ai/sdk'
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'
import { z } from 'zod/v4'
import { authorize, errorResponse, json } from './http.js'

export const MAX_WORDS = 40
const MAX_WORD_LENGTH = 100
const MODEL = 'claude-haiku-5-5'

export interface Card {
  word: string
  pos: string
  meaning: string
  example: string
  exampleJa: string
  /** つづりが間違っていそうなときの正しいつづりの候補。正しければ null */
  suggestion: string | null
}

const CardSchema = z.object({
  word: z.string(),
  pos: z.string(),
  meaning: z.string(),
  example: z.string(),
  exampleJa: z.string(),
  suggestion: z.string().nullable(),
})
const OutputSchema = z.object({ cards: z.array(CardSchema) })

const PROMPT = `TOEFL iBT対策の単語カードを作ります。学習者は日本の大学生（理系）です。
次の英単語・フレーズそれぞれについて:
- pos: 品詞を日本語1字（名・動・形・副）、フレーズは「句」
- meaning: TOEFLのリーディング・リスニングで出やすい意味を日本語で簡潔に（主要な意味を最大2つ、読点区切り、25字以内）
- example: TOEFLの講義や学術文らしい自然な英語の例文1つ（20語以内、その単語をそのまま、または活用形で含める）
- exampleJa: 例文の自然な日本語訳
- suggestion: 入力のつづりが間違っている（英語に存在しない語、または明らかな打ち間違い）なら、学習者が意図したと思われる正しいつづりを1つ。つづりが正しければ null。イギリス式のつづり、正しい活用形・複数形、実在する専門用語は間違いとしない。大文字小文字の違いだけなら null
つづりが間違っているときは、pos・meaning・example・exampleJa は正しいつづりの語について書いてください。
入力と同じ順番で cards に入れてください。各要素は {"word","pos","meaning","example","exampleJa","suggestion"}。word には入力をそのまま入れてください。`

/** リクエスト本文から単語リストを取り出す。不正ならエラーメッセージを返す */
function parseWords(body: unknown): string[] | string {
  if (!body || typeof body !== 'object' || !('words' in body)) return 'words がありません'
  const words = (body as { words: unknown }).words
  if (!Array.isArray(words)) return 'words は配列で指定してください'
  if (words.length === 0) return 'words が空です'
  if (words.length > MAX_WORDS) return `一度に生成できるのは${MAX_WORDS}語までです`
  const out: string[] = []
  for (const w of words) {
    if (typeof w !== 'string') return 'words の要素は文字列にしてください'
    const t = w.trim()
    if (!t || t.length > MAX_WORD_LENGTH) return `単語は1〜${MAX_WORD_LENGTH}文字にしてください`
    out.push(t)
  }
  return out
}

export async function generate(words: string[]): Promise<Card[]> {
  const client = new Anthropic() // ANTHROPIC_API_KEY を環境変数から読む
  const message = await client.messages.parse({
    model: MODEL,
    max_tokens: 16000,
    output_config: { effort: 'low', format: zodOutputFormat(OutputSchema) },
    messages: [{ role: 'user', content: `${PROMPT}\n\n${words.join('\n')}` }],
  })
  if (message.stop_reason === 'refusal') throw new GenerationError('生成が拒否されました')
  if (message.stop_reason === 'max_tokens') throw new GenerationError('生成結果が長すぎて途中で切れました')
  const cards = message.parsed_output?.cards
  if (!cards) throw new GenerationError('生成結果を読み取れませんでした')

  // 入力語と対応づける（大文字小文字無視で一致、なければ同じ順番）
  const byWord = new Map(cards.map((c) => [c.word.trim().toLowerCase(), c]))
  return words.map((word, i) => {
    const c = byWord.get(word.toLowerCase()) ?? cards[i]
    if (!c) throw new GenerationError(`「${word}」の生成結果がありません`)
    return {
      word,
      pos: c.pos.trim(),
      meaning: c.meaning.trim(),
      example: c.example.trim(),
      exampleJa: c.exampleJa.trim(),
      suggestion: normalizeSuggestion(word, c.suggestion),
    }
  })
}

/** 候補を整える。空・入力と同じ（大文字小文字無視）・長すぎるものは「候補なし」にする */
export function normalizeSuggestion(word: string, suggestion: string | null | undefined): string | null {
  const norm = (t: string) => t.trim().replace(/\s+/g, ' ')
  const s = suggestion ? norm(suggestion) : ''
  if (!s || s.length > MAX_WORD_LENGTH) return null
  if (s.toLowerCase() === norm(word).toLowerCase()) return null
  return s
}

class GenerationError extends Error {}

export async function handleEnrich(request: Request): Promise<Response> {
  if (request.method !== 'POST') return errorResponse(405, 'POST で呼び出してください')

  const auth = await authorize(request)
  if (auth instanceof Response) return auth

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return errorResponse(400, '本文が JSON ではありません')
  }
  const words = parseWords(body)
  if (typeof words === 'string') return errorResponse(400, words)

  if (!process.env.ANTHROPIC_API_KEY) return errorResponse(500, 'サーバーに ANTHROPIC_API_KEY が設定されていません')

  try {
    return json(200, await generate(words))
  } catch (e) {
    if (e instanceof GenerationError) return errorResponse(502, e.message)
    if (e instanceof Anthropic.AuthenticationError) {
      return errorResponse(500, 'Anthropic の API キーが無効です')
    }
    if (e instanceof Anthropic.RateLimitError) {
      return errorResponse(429, '生成の回数制限に達しました。少し待ってから再試行してください')
    }
    if (e instanceof Anthropic.APIError) {
      console.error('Anthropic API error', e.status, e.message)
      return errorResponse(502, `生成に失敗しました（Anthropic API ${e.status ?? 'エラー'}）`)
    }
    console.error('enrich failed', e)
    return errorResponse(500, '生成中に予期しないエラーが起きました')
  }
}
