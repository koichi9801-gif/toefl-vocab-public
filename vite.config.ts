import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

/** 開発サーバーで扱う API と、そのハンドラのモジュール・関数名 */
const DEV_ROUTES = {
  '/api/enrich': { module: '/api/_lib/enrich.ts', handler: 'handleEnrich' },
  '/api/quick-add': { module: '/api/_lib/quickAdd.ts', handler: 'handleQuickAdd' },
  '/api/audio': { module: '/api/_lib/audio.ts', handler: 'handleAudio' },
} as const

/**
 * 開発サーバー専用: /api/* を Vercel と同じハンドラで処理する。
 * これで `npm run dev` だけで自動生成・発音まで動く（vercel dev 不要）。
 */
function devApi(): Plugin {
  return {
    name: 'dev-api',
    apply: 'serve',
    configureServer(server) {
      // ANTHROPIC_API_KEY など VITE_ の付かない変数もサーバー側の process.env にだけ入れる
      const env = loadEnv(server.config.mode, server.config.root, '')
      for (const [k, v] of Object.entries(env)) process.env[k] ??= v

      for (const [route, { module, handler }] of Object.entries(DEV_ROUTES)) {
        server.middlewares.use(route, async (req, res) => {
          try {
            const chunks: Buffer[] = []
            for await (const chunk of req) chunks.push(chunk as Buffer)
            const headers = new Headers()
            for (const [k, v] of Object.entries(req.headers)) {
              if (typeof v === 'string') headers.set(k, v)
              else if (Array.isArray(v)) headers.set(k, v.join(', '))
            }
            const method = req.method ?? 'GET'
            const request = new Request(`http://localhost${req.originalUrl ?? route}`, {
              method,
              headers,
              body: method === 'GET' || method === 'HEAD' ? undefined : Buffer.concat(chunks),
            })
            const mod = (await server.ssrLoadModule(module)) as Record<string, (r: Request) => Promise<Response>>
            const response = await mod[handler](request)
            res.statusCode = response.status
            response.headers.forEach((value, key) => res.setHeader(key, value))
            res.end(Buffer.from(await response.arrayBuffer()))
          } catch (e) {
            console.error(e)
            res.statusCode = 500
            res.setHeader('content-type', 'application/json; charset=utf-8')
            res.end(JSON.stringify({ error: '開発サーバーでエラーが起きました' }))
          }
        })
      }
    },
  }
}

export default defineConfig({
  plugins: [
    react(),
    devApi(),
    VitePWA({
      // 新しい版が来ても勝手にリロードしない（クイズの途中で消えないように）。UpdateToast で知らせる
      registerType: 'prompt',
      // public/icon.svg からアイコンを生成し、<link> と manifest の icons を入れる（pwa-assets.config.ts）
      // theme-color は index.html でライト・ダーク別に指定しているので、ここでは足さない
      pwaAssets: { config: true, overrideManifestIcons: true, injectThemeColor: false },
      manifest: {
        name: 'TOEFL Vocabulary',
        short_name: 'TOEFL Vocabulary',
        description: '自分専用のTOEFL対策単語帳',
        lang: 'ja',
        display: 'standalone',
        start_url: '/',
        scope: '/',
        background_color: '#ffffff',
        theme_color: '#1f3fd6',
      },
      workbox: {
        // /api/* はサーバーレス関数なので、Service Worker が index.html を返さないようにする
        navigateFallbackDenylist: [/^\/api\//],
        // オフラインでもフォントが崩れないように Google Fonts はキャッシュ（単語データ・音声はしない）
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.origin === 'https://fonts.googleapis.com',
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'google-fonts-css' },
          },
          {
            urlPattern: ({ url }) => url.origin === 'https://fonts.gstatic.com',
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts',
              expiration: { maxEntries: 30, maxAgeSeconds: 60 * 60 * 24 * 365 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
})
