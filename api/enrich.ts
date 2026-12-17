// Vercel サーバーレス関数: POST /api/enrich
// 本体は api/_lib/enrich.ts（_ 始まりのファイルは関数として公開されない）
import { handleEnrich } from './_lib/enrich.js'

export const maxDuration = 60

export function POST(request: Request): Promise<Response> {
  return handleEnrich(request)
}
