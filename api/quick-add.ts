// Vercel サーバーレス関数: POST /api/quick-add（Apple ショートカットからの単語登録）
// 本体は api/_lib/quickAdd.ts（_ 始まりのファイルは関数として公開されない）
import { handleQuickAdd } from './_lib/quickAdd.js'

export const maxDuration = 60

export function POST(request: Request): Promise<Response> {
  return handleQuickAdd(request)
}
