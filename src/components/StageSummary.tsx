import { useMemo } from 'react'
import { localToday } from '../lib/date'
import { INT, isDue } from '../lib/srs'
import type { Word } from '../lib/types'
import { levelLabel } from './levels'

/** PC上部の箱: 今日 / 1日 / 3日 / 7日 / 14日 / 30日 / 習得 */
export default function StageSummary({ words }: { words: Word[] }) {
  const today = localToday()
  const boxes = useMemo(() => {
    const byLevel = INT.map((_, i) => words.filter((w) => !w.mastered && w.level === i + 1).length)
    return [
      { key: 'today', label: '今日', count: words.filter((w) => isDue(w, today)).length },
      ...byLevel.map((count, i) => ({ key: `l${i + 1}`, label: levelLabel(i + 1), count })),
      { key: 'mastered', label: '習得', count: words.filter((w) => w.mastered).length },
    ]
  }, [words, today])

  return (
    <ul className="stages" aria-label="段階ごとの単語数">
      {boxes.map((b) => (
        <li key={b.key} className={b.key === 'today' ? 'stage today' : 'stage'}>
          <span className="stage-count">{b.count}</span>
          <span className="stage-label">{b.label}</span>
        </li>
      ))}
    </ul>
  )
}
