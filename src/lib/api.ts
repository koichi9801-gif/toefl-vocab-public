import { supabase } from './supabase'

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message)
  }
}

/** 自分の /api/* を Supabase のアクセストークン付きで呼ぶ */
async function callApi(method: 'GET' | 'POST', path: string, payload?: unknown, signal?: AbortSignal): Promise<unknown> {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  if (!token) throw new ApiError('ログインが必要です', 401)

  const res = await fetch(path, {
    method,
    headers: {
      authorization: `Bearer ${token}`,
      ...(payload === undefined ? {} : { 'content-type': 'application/json' }),
    },
    body: payload === undefined ? undefined : JSON.stringify(payload),
    signal,
  })
  const body: unknown = await res.json().catch(() => null)
  if (!res.ok) {
    const msg = body && typeof body === 'object' && 'error' in body ? String(body.error) : `HTTP ${res.status}`
    throw new ApiError(msg, res.status)
  }
  return body
}

export function postApi(path: string, payload: unknown, signal?: AbortSignal): Promise<unknown> {
  return callApi('POST', path, payload, signal)
}

export function getApi(path: string, signal?: AbortSignal): Promise<unknown> {
  return callApi('GET', path, undefined, signal)
}
