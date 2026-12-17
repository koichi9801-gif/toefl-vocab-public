import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Word } from './types'

const postApi = vi.fn()
const updateWord = vi.fn()
const prefetchAudio = vi.fn()
vi.mock('./api', () => ({ postApi: (...a: unknown[]) => postApi(...a) }))
vi.mock('./words', () => ({ MAX_BATCH: 40, updateWord: (...a: unknown[]) => updateWord(...a) }))
vi.mock('./pronounce', () => ({ prefetchAudio: (...a: unknown[]) => prefetchAudio(...a) }))

const { correctSpelling, enrichWords, findDuplicate } = await import('./enrich')

const word = (p: Partial<Word>): Word => ({
  id: 'id1', user_id: 'u', word: 'recieve', pos: '動', meaning: '受け取る', example: 'old', example_ja: '古い',
  level: 3, due: '2026-12-20', mastered: false, right_count: 2, wrong_count: 1, last_answered_at: null,
  created_at: '2026-12-01T00:00:00Z', suggestion: 'receive', ...p,
})

beforeEach(() => {
  postApi.mockReset()
  prefetchAudio.mockReset()
  updateWord.mockReset().mockImplementation(async (id: string, patch: Partial<Word>) => word({ id, ...patch }))
})

describe('enrichWords', () => {
  it('候補があれば suggestion を保存し、なければ suggestion を送らない', async () => {
    const card = { pos: '動', meaning: 'm', example: 'e', exampleJa: 'j' }
    postApi.mockResolvedValue([
      { ...card, word: 'recieve', suggestion: 'receive' },
      { ...card, word: 'mitigate', suggestion: null },
    ])
    await enrichWords([word({ meaning: null, suggestion: undefined }), word({ id: 'id2', word: 'mitigate', meaning: null, suggestion: undefined })])
    expect(updateWord.mock.calls[0][1]).toMatchObject({ suggestion: 'receive' })
    expect(updateWord.mock.calls[1][1]).not.toHaveProperty('suggestion')
  })

  it('suggestion 列がまだなければ、候補を捨てて意味・例文だけ保存する', async () => {
    postApi.mockResolvedValue([{ word: 'recieve', pos: '動', meaning: 'm', example: 'e', exampleJa: 'j', suggestion: 'receive' }])
    updateWord.mockRejectedValueOnce({ code: 'PGRST204', message: "Could not find the 'suggestion' column of 'words' in the schema cache" })
    const [row] = await enrichWords([word({ meaning: null, suggestion: undefined })])
    expect(updateWord).toHaveBeenCalledTimes(2)
    expect(updateWord.mock.calls[1][1]).toEqual({ pos: '動', meaning: 'm', example: 'old', example_ja: '古い' })
    expect(row.meaning).toBe('m')
  })
})

describe('correctSpelling', () => {
  it('候補のつづりで生成し、単語・意味・例文を上書きして候補を消す（記録はそのまま）', async () => {
    postApi.mockResolvedValue([{ word: 'receive', pos: '動', meaning: '受け取る、受領する', example: 'We receive data.', exampleJa: '受け取る。', suggestion: null }])
    const { word: fixed, enrichError } = await correctSpelling(word({}))
    expect(postApi).toHaveBeenCalledWith('/api/enrich', { words: ['receive'] })
    const patch = updateWord.mock.calls[0][1]
    expect(patch).toEqual({
      word: 'receive', suggestion: null, pos: '動', meaning: '受け取る、受領する',
      example: 'We receive data.', example_ja: '受け取る。',
    })
    expect(patch).not.toHaveProperty('level')
    expect(enrichError).toBeUndefined()
    expect(fixed.word).toBe('receive')
    expect(prefetchAudio).toHaveBeenCalledWith('receive', 'word')
    expect(prefetchAudio).toHaveBeenCalledWith('We receive data.', 'example')
  })

  it('生成に失敗しても訂正はし、意味・例文は空にしてエラーを返す', async () => {
    postApi.mockRejectedValue(new Error('429'))
    const { enrichError } = await correctSpelling(word({}))
    expect(enrichError).toBe('429')
    expect(updateWord.mock.calls[0][1]).toEqual({
      word: 'receive', suggestion: null, pos: null, meaning: null, example: null, example_ja: null,
    })
  })
})

describe('findDuplicate', () => {
  it('訂正先が登録済み（大文字小文字無視）ならその行を返す', () => {
    const w = word({})
    expect(findDuplicate(w, [w, word({ id: 'id2', word: 'Receive', suggestion: null })])?.id).toBe('id2')
    expect(findDuplicate(w, [w])).toBeUndefined()
    expect(findDuplicate(word({ suggestion: null }), [w])).toBeUndefined()
  })
})
