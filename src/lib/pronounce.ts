/**
 * 発音の再生。
 * /api/audio から音声 URL（辞書の録音、または音声合成）を取得して再生し、
 * 取れない・再生できないとき（オフラインなど）は端末の音声（speechSynthesis）で読む。
 */
import { ApiError, getApi, postApi } from './api'
import { speak, speechSupported, unlockSpeech } from './speech'

export type AudioKind = 'word' | 'example'

// 合成音声の声を変えたら番号を上げる（端末に覚えた古い声の URL を使わないように）
const CACHE_KEY = 'toefl-vocab.audio.v3'
const RESOLVE_TIMEOUT_MS = 10_000

export const pronunciationSupported = speechSupported || typeof Audio !== 'undefined'

/** /api/audio の返す音声。source が tts-us 以外は辞書の録音 */
export interface AudioEntry {
  url: string
  source: 'mw-us' | 'dict-us' | 'dict-uk' | 'tts-us'
  /** この端末で再生できなかった録音（配信元にブロックされる等）。次からは試さない */
  broken?: boolean
}

const normText = (text: string) => text.trim().replace(/\s+/g, ' ')
const keyOf = (kind: AudioKind, text: string) => `${kind}:${normText(text)}`

// ---------- 音声 URL のキャッシュ（端末の localStorage） ----------

let store: Record<string, AudioEntry> | null = null

function loadStore(): Record<string, AudioEntry> {
  if (!store) {
    try {
      store = (JSON.parse(localStorage.getItem(CACHE_KEY) ?? '{}') as Record<string, AudioEntry>) ?? {}
    } catch {
      store = {}
    }
  }
  return store
}

function saveStore() {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(loadStore()))
  } catch {
    // 保存できなくても今回は再生できる
  }
}

/** 音声がないとわかったもの（このセッション中は再問い合わせしない） */
const unavailable = new Set<string>()
const inflight = new Map<string, Promise<AudioEntry | null>>()

/**
 * 音声 URL を取得する。取れなければ null。
 * preferTts: 辞書の録音を飛ばして合成音声を求める（録音が再生できなかったとき）
 */
export function resolveAudio(text: string, kind: AudioKind, preferTts = false): Promise<AudioEntry | null> {
  const key = keyOf(kind, text)
  const cached = loadStore()[key]
  if (cached && (!preferTts || cached.source === 'tts-us')) return Promise.resolve(cached)
  const flightKey = `${preferTts ? 'tts' : 'any'}|${key}`
  if (unavailable.has(flightKey) || !navigator.onLine) return Promise.resolve(null)

  let p = inflight.get(flightKey)
  if (!p) {
    p = (async () => {
      try {
        const body = (await postApi(
          '/api/audio',
          { text: normText(text), kind, ...(preferTts ? { tts: true } : {}) },
          AbortSignal.timeout(RESOLVE_TIMEOUT_MS),
        )) as Partial<AudioEntry> | null
        if (typeof body?.url !== 'string' || typeof body.source !== 'string') return null
        const entry: AudioEntry = { url: body.url, source: body.source }
        loadStore()[key] = entry
        saveStore()
        return entry
      } catch (e) {
        if (e instanceof ApiError && (e.status === 400 || e.status === 404)) unavailable.add(flightKey)
        console.warn('発音の音声を取得できませんでした', e)
        return null
      } finally {
        inflight.delete(flightKey)
      }
    })()
    inflight.set(flightKey, p)
  }
  return p
}

/** 録音が再生できなかったことを覚える（オフラインのときは通信のせいなので覚えない） */
function markBroken(kind: AudioKind, text: string) {
  const entry = loadStore()[keyOf(kind, text)]
  if (!entry || !navigator.onLine) return
  entry.broken = true
  saveStore()
}

/** 再生前に音声 URL を取っておく（タップしたときすぐ鳴るように） */
export function prefetchAudio(text: string | null | undefined, kind: AudioKind) {
  if (text?.trim()) void resolveAudio(text, kind)
}

// ---------- 再生 ----------

let audio: HTMLAudioElement | null = null
function player(): HTMLAudioElement {
  if (!audio) {
    audio = new Audio()
    audio.preload = 'auto'
  }
  return audio
}

/** 0.1秒の無音 WAV */
function silentWav(): string {
  const n = 800
  const buf = new Uint8Array(44 + n)
  const v = new DataView(buf.buffer)
  const str = (o: number, s: string) => [...s].forEach((c, i) => (buf[o + i] = c.charCodeAt(0)))
  str(0, 'RIFF')
  v.setUint32(4, 36 + n, true)
  str(8, 'WAVE')
  str(12, 'fmt ')
  v.setUint32(16, 16, true)
  v.setUint16(20, 1, true) // PCM
  v.setUint16(22, 1, true) // モノラル
  v.setUint32(24, 8000, true)
  v.setUint32(28, 8000, true)
  v.setUint16(32, 1, true)
  v.setUint16(34, 8, true)
  str(36, 'data')
  v.setUint32(40, n, true)
  buf.fill(128, 44) // 8bit PCM の無音
  return `data:audio/wav;base64,${btoa(String.fromCharCode(...buf))}`
}

let unlocked = false

/**
 * iOS はユーザーのタップの中で一度再生しないと、後から（自動読み上げなどで）音が出ない。
 * タップのハンドラの中で同期的に呼ぶこと。
 */
export function unlockAudio() {
  unlockSpeech()
  if (unlocked || typeof Audio === 'undefined') return
  unlocked = true
  const a = player()
  a.src = silentWav()
  a.play().catch((e: unknown) => {
    if (e instanceof DOMException && e.name === 'NotAllowedError') unlocked = false
  })
}

let playSeq = 0

/** 発音する。新しい再生が始まったら前の再生はやめる */
export async function pronounce(text: string, kind: AudioKind): Promise<void> {
  if (!text.trim()) return
  const seq = ++playSeq
  audio?.pause()
  if (speechSupported) window.speechSynthesis.cancel()
  const stale = () => seq !== playSeq

  if (typeof Audio !== 'undefined') {
    let entry = await resolveAudio(text, kind)
    if (stale()) return
    // 前に再生できなかった録音は試さず、合成音声を求める
    if (entry?.broken) entry = await resolveAudio(text, kind, true)
    if (stale()) return
    if (entry && !(await play(entry.url))) {
      if (stale()) return
      if (entry.source !== 'tts-us') markBroken(kind, text)
      // 辞書の録音が再生できなかった（配信元にブロックされた等）→ 合成音声を取り直す
      entry = entry.source === 'tts-us' ? null : await resolveAudio(text, kind, true)
      if (stale()) return
      if (entry && (await play(entry.url))) return
    } else if (entry) {
      return
    }
    if (stale()) return
  }
  speak(text)
}

async function play(url: string): Promise<boolean> {
  const a = player()
  a.src = url
  try {
    await a.play()
    return true
  } catch (e) {
    console.warn('音声を再生できませんでした', url, e)
    return false
  }
}

// ---------- 設定画面: 合成音声の状況と試聴 ----------

export interface AudioStatus {
  tts: boolean
  voice: string
  dictionary: boolean
}

export async function fetchAudioStatus(): Promise<AudioStatus> {
  return (await getApi('/api/audio', AbortSignal.timeout(RESOLVE_TIMEOUT_MS))) as AudioStatus
}

/**
 * 合成音声で試聴する。端末の声には切り替えず、失敗したら理由を投げる。
 * 呼ぶ前にタップのハンドラ内で unlockAudio() を呼ぶこと（iOS）。
 */
export async function previewTts(text: string): Promise<void> {
  const body = (await postApi(
    '/api/audio',
    { text, kind: 'example', tts: true },
    AbortSignal.timeout(RESOLVE_TIMEOUT_MS),
  )) as Partial<AudioEntry> | null
  if (typeof body?.url !== 'string') throw new Error('音声の URL が返ってきませんでした')
  ++playSeq
  if (speechSupported) window.speechSynthesis.cancel()
  const a = player()
  a.src = body.url
  await a.play()
}
