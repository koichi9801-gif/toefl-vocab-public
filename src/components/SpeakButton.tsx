import { useState } from 'react'
import { pronounce, pronunciationSupported, unlockAudio, type AudioKind } from '../lib/pronounce'

interface Props {
  text: string
  kind: AudioKind
  label?: string
}

/** 発音ボタン（再生できない環境では表示しない） */
export default function SpeakButton({ text, kind, label = '発音を聞く' }: Props) {
  const [loading, setLoading] = useState(false)
  if (!pronunciationSupported) return null
  return (
    <button
      type="button"
      className={loading ? 'speak-btn loading' : 'speak-btn'}
      aria-label={label}
      title={label}
      onClick={async (e) => {
        e.stopPropagation()
        unlockAudio() // iOS: タップの中で再生を許可しておく
        setLoading(true)
        try {
          await pronounce(text, kind)
        } finally {
          setLoading(false)
        }
      }}
    >
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
        <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4z" fill="currentColor" />
        <path
          d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>
    </button>
  )
}
