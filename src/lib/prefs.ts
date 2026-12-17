import { useSyncExternalStore } from 'react'

/** 端末ごとの設定（localStorage）。「出題時に自動で読み上げ」 */
const AUTO_SPEAK_KEY = 'toefl-vocab.autoSpeak'

const listeners = new Set<() => void>()
// localStorage が使えない環境（プライベートモードなど）でもその場では切り替えられるように
let memory = false

function readAutoSpeak(): boolean {
  try {
    const v = localStorage.getItem(AUTO_SPEAK_KEY)
    return v === null ? memory : v === '1'
  } catch {
    return memory
  }
}

function subscribe(cb: () => void) {
  listeners.add(cb)
  const onStorage = (e: StorageEvent) => {
    if (e.key === AUTO_SPEAK_KEY) cb()
  }
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(cb)
    window.removeEventListener('storage', onStorage)
  }
}

export function setAutoSpeak(value: boolean) {
  memory = value
  try {
    localStorage.setItem(AUTO_SPEAK_KEY, value ? '1' : '0')
  } catch {
    // 保存できなくてもメモリ上の値で動かす
  }
  listeners.forEach((l) => l())
}

export function useAutoSpeak(): [boolean, (value: boolean) => void] {
  return [useSyncExternalStore(subscribe, readAutoSpeak, () => false), setAutoSpeak]
}
