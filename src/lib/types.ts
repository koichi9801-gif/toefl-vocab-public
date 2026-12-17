export interface Word {
  id: string
  user_id: string
  word: string
  pos: string | null
  meaning: string | null
  example: string | null
  example_ja: string | null
  level: number
  due: string | null // 'YYYY-MM-DD'（ローカル日付）
  mastered: boolean
  right_count: number
  wrong_count: number
  last_answered_at: string | null
  created_at: string
  /** つづりの訂正候補（「もしかして」）。列を追加する前のデータベースでは undefined */
  suggestion?: string | null
  /** 単語が出てきた文（ショートカットからの登録時に保存）。列を追加する前は undefined */
  contexts?: string[]
}

export type WordPatch = Partial<Omit<Word, 'id' | 'user_id' | 'created_at'>>
