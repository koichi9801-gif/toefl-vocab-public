/**
 * CSV の読み書き（RFC 4180）。ダブルクォートで囲んだ値の中のカンマ・改行・"" に対応する。
 * 先頭の BOM と、CRLF / LF のどちらの改行も受け付ける。
 */
export function parseCsv(text: string): string[][] {
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false

  for (let i = 0; i < src.length; i++) {
    const c = src[i]
    if (quoted) {
      if (c === '"') {
        if (src[i + 1] === '"') {
          field += '"'
          i++
        } else quoted = false
      } else field += c
      continue
    }
    if (c === '"') quoted = true
    else if (c === ',') {
      row.push(field)
      field = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else field += c
  }
  if (field !== '' || row.length > 0) {
    row.push(field)
    rows.push(row)
  }
  // 空行（何も入っていない行）は捨てる
  return rows.filter((r) => r.some((v) => v.trim() !== ''))
}

function escapeField(v: string): string {
  return /[",\r\n]/.test(v) || v !== v.trim() ? `"${v.replace(/"/g, '""')}"` : v
}

/** 行の配列を CSV にする。Excel でも文字化けしないよう先頭に BOM、改行は CRLF */
export function toCsv(rows: string[][]): string {
  return '﻿' + rows.map((r) => r.map(escapeField).join(',')).join('\r\n') + '\r\n'
}
