// Vercel サーバーレス関数: POST /api/audio（音声 URL）、GET /api/audio（設定状況）
// 本体は api/_lib/audio.ts（_ 始まりのファイルは関数として公開されない）
import { handleAudio } from './_lib/audio.js'

export const maxDuration = 30

export function POST(request: Request): Promise<Response> {
  return handleAudio(request)
}

export function GET(request: Request): Promise<Response> {
  return handleAudio(request)
}
