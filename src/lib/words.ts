import { localToday } from './date'
import { supabase } from './supabase'
import type { Word, WordPatch } from './types'
import type { ImportedWord } from './backup'

export const MAX_BATCH = 40

/** 1行1語（カンマ区切りも可）を分割し、空要素と入力内の重複（大文字小文字無視）を除く */
export function parseWordInput(text: string): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of text.split(/[\n,，、]/)) {
    const w = raw.trim().replace(/\s+/g, ' ')
    if (!w) continue
    const key = w.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(w)
  }
  return out
}

export async function fetchWords(): Promise<Word[]> {
  const { data, error } = await supabase
    .from('words')
    .select('*')
    .order('created_at', { ascending: false })
  if (error) throw error
  return data as Word[]
}

/** 既存語を除いて登録する。登録した行とスキップした語を返す */
export async function addWords(
  input: string[],
  existing: Word[],
): Promise<{ added: Word[]; skipped: string[] }> {
  const have = new Set(existing.map((w) => w.word.toLowerCase()))
  const skipped = input.filter((w) => have.has(w.toLowerCase()))
  const toAdd = input.filter((w) => !have.has(w.toLowerCase()))
  if (toAdd.length === 0) return { added: [], skipped }

  const today = localToday()
  const { data, error } = await supabase
    .from('words')
    .insert(toAdd.map((word) => ({ word, level: 0, due: today, mastered: false })))
    .select('*')
  if (error) throw error
  return { added: data as Word[], skipped }
}

/** CSV から読んだ語をまとめて登録する（多いときは分けて送る）。登録した行を返す */
export async function importWords(rows: ImportedWord[], chunkSize = 500): Promise<Word[]> {
  const added: Word[] = []
  for (let i = 0; i < rows.length; i += chunkSize) {
    const { data, error } = await supabase
      .from('words')
      .insert(rows.slice(i, i + chunkSize))
      .select('*')
    if (error) throw error
    added.push(...(data as Word[]))
  }
  return added
}

export async function updateWord(id: string, patch: WordPatch): Promise<Word> {
  const { data, error } = await supabase
    .from('words')
    .update(patch)
    .eq('id', id)
    .select('*')
    .single()
  if (error) throw error
  return data as Word
}

export async function deleteWord(id: string): Promise<void> {
  const { error } = await supabase.from('words').delete().eq('id', id)
  if (error) throw error
}
