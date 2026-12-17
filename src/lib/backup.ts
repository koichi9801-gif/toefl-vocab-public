/**
 * Artifact 版のバックアップ（スプレッドシート「TOEFL単語帳 バックアップ」）と同じ列の CSV と、
 * words テーブルの行を相互に変換する。
 */
import { parseCsv, toCsv } from './csv'
import { localDateOf, localToday } from './date'
import type { Word } from './types'

export const BACKUP_COLUMNS = [
  '単語',
  '品詞',
  '意味',
  '例文',
  '例文訳',
  '段階',
  '次回出題',
  '習得',
  '正解数',
  '不正解数',
  '登録日',
] as const
type Column = (typeof BACKUP_COLUMNS)[number]

/** 取り込む1語（words への insert にそのまま使える形） */
export interface ImportedWord {
  word: string
  pos: string | null
  meaning: string | null
  example: string | null
  example_ja: string | null
  level: number
  due: string | null
  mastered: boolean
  right_count: number
  wrong_count: number
  created_at?: string
}

export interface ImportPlan {
  /** 新しく登録する語 */
  toAdd: ImportedWord[]
  /** 登録済み（またはファイル内で重複）のためスキップする語 */
  skipped: string[]
  /** 単語が空などで読めなかった行の番号（1始まり、見出し行を含む） */
  invalidRows: number[]
}

const pad = (n: number) => String(n).padStart(2, '0')

/** '2026-12-09' '2026/12/9' などを 'YYYY-MM-DD' に。読めなければ null */
export function parseDate(v: string): string | null {
  const m = v.trim().match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/)
  if (!m) return null
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const date = new Date(y, mo - 1, d)
  if (date.getFullYear() !== y || date.getMonth() !== mo - 1 || date.getDate() !== d) return null
  return `${y}-${pad(mo)}-${pad(d)}`
}

function parseCount(v: string): number {
  const n = Number.parseInt(v.trim(), 10)
  return Number.isFinite(n) && n > 0 ? n : 0
}

const text = (v: string) => v.trim() || null

/**
 * CSV を読み、登録済みの語（大文字小文字を無視）を除いた取り込み内容を作る。
 * 見出し行で列を探すので、列の順番が違っても読める。「単語」列がなければ例外。
 */
export function planImport(csv: string, existing: Pick<Word, 'word'>[], today = localToday()): ImportPlan {
  const rows = parseCsv(csv)
  if (rows.length === 0) throw new Error('CSV が空です')
  const header = rows[0].map((h) => h.trim())
  const index = Object.fromEntries(BACKUP_COLUMNS.map((c) => [c, header.indexOf(c)])) as Record<Column, number>
  if (index['単語'] < 0) throw new Error('「単語」の列が見つかりません。バックアップのスプレッドシートを CSV でダウンロードしたものを選んでください')
  const get = (row: string[], c: Column) => (index[c] >= 0 ? (row[index[c]] ?? '') : '')

  const have = new Set(existing.map((w) => w.word.toLowerCase()))
  const plan: ImportPlan = { toAdd: [], skipped: [], invalidRows: [] }

  rows.slice(1).forEach((row, i) => {
    const word = get(row, '単語').trim().replace(/\s+/g, ' ')
    if (!word) {
      plan.invalidRows.push(i + 2)
      return
    }
    const key = word.toLowerCase()
    if (have.has(key)) {
      plan.skipped.push(word)
      return
    }
    have.add(key)

    const rawLevel = Number.parseInt(get(row, '段階').trim(), 10)
    let level = Number.isFinite(rawLevel) ? Math.min(6, Math.max(0, rawLevel)) : 0
    const mastered = get(row, '習得').trim() === '済' || level === 6
    if (mastered) level = 6
    const created = parseDate(get(row, '登録日'))

    plan.toAdd.push({
      word,
      pos: text(get(row, '品詞')),
      meaning: text(get(row, '意味')),
      example: text(get(row, '例文')),
      example_ja: text(get(row, '例文訳')),
      level,
      // 習得済みは出題しない。未習得で日付がなければ今日から出題する
      due: mastered ? null : (parseDate(get(row, '次回出題')) ?? today),
      mastered,
      right_count: parseCount(get(row, '正解数')),
      wrong_count: parseCount(get(row, '不正解数')),
      // 登録日はローカル日付の0時として入れる
      ...(created && { created_at: new Date(`${created}T00:00:00`).toISOString() }),
    })
  })
  return plan
}

/** 単語一覧をバックアップと同じ列の CSV にする（登録の古い順） */
export function exportCsv(words: Word[]): string {
  const sorted = [...words].sort((a, b) => a.created_at.localeCompare(b.created_at))
  return toCsv([
    [...BACKUP_COLUMNS],
    ...sorted.map((w) => [
      w.word,
      w.pos ?? '',
      w.meaning ?? '',
      w.example ?? '',
      w.example_ja ?? '',
      String(w.level),
      w.due ?? '',
      w.mastered ? '済' : '',
      String(w.right_count),
      String(w.wrong_count),
      localDateOf(w.created_at),
    ]),
  ])
}
