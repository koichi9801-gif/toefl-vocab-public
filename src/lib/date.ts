const pad = (n: number) => String(n).padStart(2, '0')

/** 端末のローカル日付を 'YYYY-MM-DD' で返す（UTCは使わない） */
export function localToday(now: Date = new Date()): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

/** 'YYYY-MM-DD' に days 日を足す（ローカル日付として計算） */
export function addDays(ymd: string, days: number): string {
  const [y, m, d] = ymd.split('-').map(Number)
  return localToday(new Date(y, m - 1, d + days))
}

/** ISO 時刻（timestamptz）を端末のローカル日付 'YYYY-MM-DD' にする */
export function localDateOf(iso: string): string {
  return localToday(new Date(iso))
}
