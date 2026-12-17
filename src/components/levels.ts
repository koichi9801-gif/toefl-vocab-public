import { INT } from '../lib/srs'

export function levelLabel(level: number): string {
  if (level <= 0) return '新規'
  if (level >= 6) return '習得'
  return `${INT[level - 1]}日`
}
