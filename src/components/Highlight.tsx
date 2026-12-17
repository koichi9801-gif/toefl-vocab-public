function escapeRegExp(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** 例文中の単語（活用形を含む）をハイライトする */
export default function Highlight({ text, word }: { text: string; word: string }) {
  const w = word.trim()
  // 活用形に対応するため、語末の e / y を落とした語幹で前方一致させる（フレーズはそのまま）
  const stem = !w.includes(' ') && w.length > 4 ? w.replace(/[ey]$/i, '') : w
  const re = new RegExp(`\\b(${escapeRegExp(stem)}[a-z]*)`, 'gi')
  const parts = text.split(re)
  return (
    <>
      {parts.map((p, i) => (i % 2 === 1 ? <mark key={i}>{p}</mark> : p))}
    </>
  )
}
