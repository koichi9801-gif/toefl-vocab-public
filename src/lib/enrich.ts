import { postApi } from './api'
import { updateWord, MAX_BATCH } from './words'
import { errorMessage } from './errors'
import { prefetchAudio } from './pronounce'
import type { Word } from './types'

interface Card {
  word: string
  pos: string
  meaning: string
  example: string
  exampleJa: string
  /** つづりが間違っていそうなときの候補。古いサーバーからは来ない */
  suggestion?: string | null
}

/** 意味か例文が空の単語（=自動生成の対象） */
export function needsEnrich(w: Word): boolean {
  return !w.meaning?.trim() || !w.example?.trim()
}

/** /api/enrich を呼ぶ（Supabase のアクセストークンを付ける） */
async function requestEnrich(words: string[]): Promise<Card[]> {
  const body = await postApi('/api/enrich', { words })
  if (!Array.isArray(body)) throw new Error('生成結果の形式が不正です')
  return body as Card[]
}

/** 品詞・意味・例文・和訳を生成して空の項目を埋め、更新後の行を返す（40語ずつまとめて生成） */
export async function enrichWords(targets: Word[]): Promise<Word[]> {
  const updated: Word[] = []
  for (let i = 0; i < targets.length; i += MAX_BATCH) {
    const chunk = targets.slice(i, i + MAX_BATCH)
    const cards = await requestEnrich(chunk.map((w) => w.word))
    const rows = await Promise.all(
      chunk.map((w, j) => {
        const c = cards[j]
        // 手で入力済みの項目は上書きしない
        const patch = {
          pos: w.pos?.trim() || c.pos || null,
          meaning: w.meaning?.trim() || c.meaning || null,
          example: w.example?.trim() || c.example || null,
          example_ja: w.example_ja?.trim() || c.exampleJa || null,
        }
        if (!c.suggestion) return updateWord(w.id, patch)
        // suggestion 列を追加する前のデータベースでは、候補を捨てて意味・例文だけ保存する
        return updateWord(w.id, { ...patch, suggestion: c.suggestion }).catch((e: unknown) => {
          if (isMissingSuggestionColumn(e)) return updateWord(w.id, patch)
          throw e
        })
      }),
    )
    updated.push(...rows)
  }
  return updated
}

/** suggestion 列がまだない（supabase/schema.sql の追加分を実行していない）ときのエラーか */
export function isMissingSuggestionColumn(e: unknown): boolean {
  const msg = e && typeof e === 'object' && 'message' in e ? String((e as { message: unknown }).message) : ''
  return msg.includes("'suggestion'") || msg.includes('words.suggestion')
}

/** 訂正先と同じ単語（大文字小文字無視）が既に登録されていれば、その行 */
export function findDuplicate(w: Word, all: Word[]): Word | undefined {
  const to = w.suggestion?.trim().toLowerCase()
  if (!to) return undefined
  return all.find((x) => x.id !== w.id && x.word.toLowerCase() === to)
}

/**
 * 単語を訂正候補のつづりに直し、意味・例文・和訳をその単語で作り直す（手で直した項目も上書き）。
 * 段階・次回出題・正解数などの記録はそのまま。生成に失敗しても訂正はして、enrichError を返す
 * （意味などは空になるので、一覧の「生成」で再試行できる）。
 */
export async function correctSpelling(w: Word): Promise<{ word: Word; enrichError?: string }> {
  const to = w.suggestion?.trim()
  if (!to) throw new Error('訂正候補がありません')
  let card: Card | undefined
  let enrichError: string | undefined
  try {
    ;[card] = await requestEnrich([to])
  } catch (e) {
    enrichError = errorMessage(e)
  }
  const word = await updateWord(w.id, {
    word: to,
    suggestion: card?.suggestion || null,
    pos: card?.pos || null,
    meaning: card?.meaning || null,
    example: card?.example || null,
    example_ja: card?.exampleJa || null,
  })
  // 発音も新しいつづりで取り直しておく（音声はつづりごとに作られる）
  prefetchAudio(word.word, 'word')
  prefetchAudio(word.example, 'example')
  return { word, enrichError }
}

/** 候補を使わず、今のつづりのままにする */
export function dismissSuggestion(w: Word): Promise<Word> {
  return updateWord(w.id, { suggestion: null })
}
