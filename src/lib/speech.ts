/** Web Speech API（speechSynthesis）での発音。辞書・合成音声が使えないときの予備（src/lib/pronounce.ts） */

export const speechSupported =
  typeof window !== 'undefined' &&
  'speechSynthesis' in window &&
  typeof SpeechSynthesisUtterance !== 'undefined'

/** 高品質な en-US の声（この順で優先） */
const PREFERRED = ['Samantha', 'Ava', 'Google US English']

type VoiceLike = Pick<SpeechSynthesisVoice, 'name' | 'lang'>

const normLang = (lang: string) => lang.replace('_', '-').toLowerCase()

/**
 * 学習に向かない声（Mac / iPhone の効果音的な声、Eloquence の古い合成音声、ロボット風の旧音声）。
 * どれも lang が en-US なので、名前で除く（iOS では "Eddy (English (US))" のように後ろに付くことがある）
 */
const UNUSABLE = new RegExp(
  '^(' +
    [
      'Albert', 'Bad News', 'Bahh', 'Bells', 'Boing', 'Bubbles', 'Cellos', 'Deranged', 'Good News',
      'Hysterical', 'Jester', 'Organ', 'Pipe Organ', 'Superstar', 'Trinoids', 'Whisper', 'Wobble', 'Zarvox',
      'Eddy', 'Flo', 'Grandma', 'Grandpa', 'Reed', 'Rocko', 'Sandy', 'Shelley',
      'Fred', 'Junior', 'Kathy', 'Ralph',
    ].join('|') +
    ')(\\s|\\(|$)',
  'i',
)

/** 学習に使える声か */
export function isUsableVoice(v: VoiceLike): boolean {
  return !UNUSABLE.test(v.name.trim())
}

/** 同名の声が複数あるとき（Ava と Ava (Premium) など）は高音質版を優先する */
function quality(v: VoiceLike): number {
  if (/premium/i.test(v.name)) return 2
  if (/enhanced/i.test(v.name)) return 1
  return 0
}

/** 使う声を選ぶ: 優先リストの en-US → 任意の en-US → イギリス英語（en-GB）。それ以外の英語は使わない */
export function pickVoice<T extends VoiceLike>(voices: readonly T[]): T | null {
  const usable = voices.filter(isUsableVoice)
  const us = usable.filter((v) => normLang(v.lang) === 'en-us')
  for (const name of PREFERRED) {
    const re = new RegExp(`\\b${name}\\b`, 'i')
    const hits = us.filter((v) => re.test(v.name)).sort((a, b) => quality(b) - quality(a))
    if (hits.length > 0) return hits[0]
  }
  // どちらもなければ null（声を指定せず lang = 'en-US' でブラウザに任せる）
  return us[0] ?? usable.find((v) => normLang(v.lang) === 'en-gb') ?? null
}

/** 選べる声: アメリカ英語 → イギリス英語の順、それぞれ名前順 */
export function englishVoices<T extends VoiceLike>(voices: readonly T[]): T[] {
  const rank = (v: VoiceLike) => (normLang(v.lang) === 'en-us' ? 0 : normLang(v.lang) === 'en-gb' ? 1 : -1)
  return voices
    .filter((v) => rank(v) >= 0 && isUsableVoice(v))
    .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name))
}

// ---------- 設定で選んだ声（端末ごとに localStorage） ----------

const VOICE_KEY = 'toefl-vocab.voiceURI'

export function getPreferredVoiceURI(): string | null {
  try {
    return localStorage.getItem(VOICE_KEY)
  } catch {
    return null
  }
}

/** null で「自動」に戻す */
export function setPreferredVoiceURI(uri: string | null) {
  try {
    if (uri) localStorage.setItem(VOICE_KEY, uri)
    else localStorage.removeItem(VOICE_KEY)
  } catch {
    // 保存できなくても今回は使う
  }
  refreshVoice(uri)
}

let voice: SpeechSynthesisVoice | null = null

function refreshVoice(preferred = getPreferredVoiceURI()) {
  const all = window.speechSynthesis.getVoices()
  voice = englishVoices(all).find((v) => v.voiceURI === preferred) ?? pickVoice(all)
}

/** 端末にある英語の声の一覧（読み込みが遅い端末では voiceschanged 後に増える） */
export function availableVoices(): SpeechSynthesisVoice[] {
  return speechSupported ? englishVoices(window.speechSynthesis.getVoices()) : []
}

export function onVoicesChanged(cb: () => void): () => void {
  if (!speechSupported) return () => {}
  window.speechSynthesis.addEventListener?.('voiceschanged', cb)
  return () => window.speechSynthesis.removeEventListener?.('voiceschanged', cb)
}

if (speechSupported) {
  refreshVoice()
  // Chrome などは声の一覧が非同期で読み込まれる
  onVoicesChanged(() => refreshVoice())
}

export function speak(text: string) {
  if (!speechSupported || !text.trim()) return
  const synth = window.speechSynthesis
  synth.cancel()
  if (!voice) refreshVoice()
  const u = new SpeechSynthesisUtterance(text)
  u.lang = voice?.lang.replace('_', '-') ?? 'en-US'
  if (voice) u.voice = voice
  synth.speak(u)
}

let unlocked = false

/** iOS はユーザー操作の中で一度 speak しないと音が出ないので、タップ時に無音で発話しておく */
export function unlockSpeech() {
  if (!speechSupported || unlocked) return
  const u = new SpeechSynthesisUtterance(' ')
  u.volume = 0
  window.speechSynthesis.speak(u)
  unlocked = true
}
