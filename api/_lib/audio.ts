// /api/audio の本体。単語・例文の発音音声の URL を返す。
//   単語: Merriam-Webster（米・人の録音）→ Free Dictionary（米、なければ英の録音）→ Google 音声合成（米）
//   例文: Google 音声合成（米）
// 合成した音声は Supabase Storage（audio バケット）に保存し、同じ文は二度合成しない。
// API キー（MW_API_KEY, GOOGLE_TTS_API_KEY）はサーバー側でしか読まない。
import { createClient } from '@supabase/supabase-js'
import { authorize, errorResponse, json, type AuthedUser } from './http.js'

export type AudioKind = 'word' | 'example'
export type AudioSource = 'mw-us' | 'dict-us' | 'dict-uk' | 'tts-us'

const MAX_TEXT_LENGTH = 300
const FETCH_TIMEOUT_MS = 8000
const BUCKET = 'audio'
/** 若々しい声（Google の声の説明で "Youthful"）。GOOGLE_TTS_VOICE で変えられる */
const DEFAULT_VOICE = 'en-US-Chirp3-HD-Leda'
/** 学習用に少しゆっくり */
const SPEAKING_RATE: Record<AudioKind, number> = { word: 0.9, example: 0.95 }

class NotFound extends Error {}

// ---------- Merriam-Webster（Collegiate Dictionary） ----------

/** MW の audio 名から音声ファイルの URL を作る（dictionaryapi.com の JSON ドキュメント 2.6 の規則） */
export function mwAudioUrl(audio: string): string {
  const subdir = audio.startsWith('bix')
    ? 'bix'
    : audio.startsWith('gg')
      ? 'gg'
      : /^[^a-z]/i.test(audio)
        ? 'number'
        : audio[0]
  return `https://media.merriam-webster.com/audio/prons/en/us/mp3/${subdir}/${audio}.mp3`
}

interface MwEntry {
  meta?: { id?: string; stems?: string[] }
  hwi?: { prs?: { sound?: { audio?: string } }[] }
}

/** MW の検索結果から、その語の見出し語の音声を選ぶ。見つからなければ null（候補語の文字列配列が返る場合も null） */
export function pickMwAudio(result: unknown, word: string): string | null {
  if (!Array.isArray(result)) return null
  const entries = result.filter((e): e is MwEntry => !!e && typeof e === 'object')
  const w = word.trim().toLowerCase()
  const audioOf = (e: MwEntry) => e.hwi?.prs?.find((p) => p.sound?.audio)?.sound?.audio ?? null
  // 見出し語が一致するもの（homograph の ":1" は外す）を優先し、なければ変化形（stems）で一致するもの
  const byId = entries.filter((e) => (e.meta?.id ?? '').replace(/:\d+$/, '').toLowerCase() === w)
  const byStem = entries.filter((e) => e.meta?.stems?.some((s) => s.toLowerCase() === w))
  for (const e of [...byId, ...byStem]) {
    const audio = audioOf(e)
    if (audio) return audio
  }
  return null
}

async function lookupMw(word: string): Promise<string | null> {
  const key = process.env.MW_API_KEY
  if (!key) return null
  const url = `https://www.dictionaryapi.com/api/v3/references/collegiate/json/${encodeURIComponent(word)}?key=${encodeURIComponent(key)}`
  const res = await fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) })
  if (!res.ok) throw new Error(`Merriam-Webster API ${res.status}`)
  const audio = pickMwAudio(await res.json(), word)
  return audio ? mwAudioUrl(audio) : null
}

// ---------- Free Dictionary API（dictionaryapi.dev） ----------

/** Free Dictionary の結果から米音声、なければ英音声の URL を選ぶ */
export function pickDictAudio(result: unknown): { url: string; source: 'dict-us' | 'dict-uk' } | null {
  if (!Array.isArray(result)) return null
  const urls: string[] = []
  for (const entry of result) {
    const phonetics = (entry as { phonetics?: { audio?: unknown }[] })?.phonetics
    if (!Array.isArray(phonetics)) continue
    for (const p of phonetics) if (typeof p?.audio === 'string' && p.audio) urls.push(p.audio)
  }
  const fix = (u: string) => (u.startsWith('//') ? `https:${u}` : u)
  const us = urls.find((u) => /-us\.mp3$/i.test(u))
  if (us) return { url: fix(us), source: 'dict-us' }
  const uk = urls.find((u) => /-uk\.mp3$/i.test(u))
  if (uk) return { url: fix(uk), source: 'dict-uk' }
  return null
}

async function lookupFreeDictionary(word: string) {
  const res = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`, {
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  })
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`Free Dictionary API ${res.status}`)
  return pickDictAudio(await res.json())
}

// ---------- Google Cloud Text-to-Speech ----------

function ttsVoice(): string {
  return process.env.GOOGLE_TTS_VOICE || DEFAULT_VOICE
}

async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** 音声合成して Storage に保存し、公開 URL を返す（保存済みならそのまま返す） */
async function synthesize(text: string, kind: AudioKind, user: AuthedUser): Promise<string> {
  const apiKey = process.env.GOOGLE_TTS_API_KEY
  if (!apiKey) throw new NotFound('音声合成（GOOGLE_TTS_API_KEY）が設定されていません')
  const voice = ttsVoice()
  const rate = SPEAKING_RATE[kind]

  const supabase = createClient(process.env.VITE_SUPABASE_URL!, process.env.VITE_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${user.token}` } },
  })
  const hash = await sha256Hex(`${voice}|${rate}|${text}`)
  const path = `${user.userId}/${kind}-${hash.slice(0, 40)}.mp3`
  const publicUrl = supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl

  const existing = await fetch(publicUrl, { method: 'HEAD', signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) })
  if (existing.ok) return publicUrl

  const res = await fetch('https://texttospeech.googleapis.com/v1/text:synthesize', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify({
      input: { text },
      voice: { languageCode: 'en-US', name: voice },
      audioConfig: { audioEncoding: 'MP3', speakingRate: rate },
    }),
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  })
  if (!res.ok) {
    console.error('Google TTS error', res.status, await res.text().catch(() => ''))
    throw new Error(`Google 音声合成 ${res.status}`)
  }
  const { audioContent } = (await res.json()) as { audioContent?: string }
  if (!audioContent) throw new Error('Google 音声合成の結果が空です')

  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, Buffer.from(audioContent, 'base64'), { contentType: 'audio/mpeg', upsert: false })
  // 同時に同じ文を合成した場合などの「既にある」は成功扱い
  if (error && !/exists|duplicate/i.test(error.message)) {
    console.error('Storage upload error', error)
    throw new Error(`音声の保存に失敗しました: ${error.message}`)
  }
  return publicUrl
}

// ---------- ハンドラ ----------

/** preferTts: 辞書の録音が端末で再生できなかったときに、合成音声を直接求める */
async function resolveAudio(text: string, kind: AudioKind, user: AuthedUser, preferTts: boolean) {
  if (kind === 'word' && !preferTts) {
    // 辞書が落ちていても音声合成に進む
    try {
      const mw = await lookupMw(text)
      if (mw) return { url: mw, source: 'mw-us' as const }
    } catch (e) {
      console.error('MW lookup failed', e)
    }
    try {
      const dict = await lookupFreeDictionary(text)
      if (dict) return dict
    } catch (e) {
      console.error('Free Dictionary lookup failed', e)
    }
  }
  return { url: await synthesize(text, kind, user), source: 'tts-us' as const }
}

/** GET /api/audio の返り値: 発音まわりの設定状況（キーの値そのものは返さない） */
export interface AudioStatus {
  tts: boolean
  voice: string
  dictionary: boolean
}

export async function handleAudio(request: Request): Promise<Response> {
  if (request.method !== 'POST' && request.method !== 'GET') {
    return errorResponse(405, 'GET か POST で呼び出してください')
  }

  const auth = await authorize(request)
  if (auth instanceof Response) return auth

  if (request.method === 'GET') {
    const status: AudioStatus = {
      tts: !!process.env.GOOGLE_TTS_API_KEY,
      voice: ttsVoice(),
      dictionary: !!process.env.MW_API_KEY,
    }
    return json(200, status)
  }

  let body: { text?: unknown; kind?: unknown; tts?: unknown }
  try {
    body = (await request.json()) as typeof body
  } catch {
    return errorResponse(400, '本文が JSON ではありません')
  }
  const text = typeof body?.text === 'string' ? body.text.trim().replace(/\s+/g, ' ') : ''
  const kind = body?.kind
  if (kind !== 'word' && kind !== 'example') return errorResponse(400, 'kind は word か example にしてください')
  if (!text || text.length > MAX_TEXT_LENGTH) return errorResponse(400, `text は1〜${MAX_TEXT_LENGTH}文字にしてください`)

  try {
    return json(200, await resolveAudio(text, kind, auth, body.tts === true))
  } catch (e) {
    if (e instanceof NotFound) return errorResponse(404, e.message)
    console.error('audio failed', e)
    return errorResponse(502, e instanceof Error ? e.message : '音声の取得に失敗しました')
  }
}
