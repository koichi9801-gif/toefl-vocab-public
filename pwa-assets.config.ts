import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config'

/**
 * public/icon.svg からアプリのアイコン（PNG・favicon）を build 時に生成する。
 * 原画は白地を全面に塗った正方形。角丸は iOS / Android がかけるので、余白は入れない。
 */
const white = { background: '#ffffff', fit: 'contain' } as const

export default defineConfig({
  headLinkOptions: { preset: '2023' },
  preset: {
    ...minimal2023Preset,
    transparent: { ...minimal2023Preset.transparent, padding: 0, resizeOptions: white },
    maskable: { ...minimal2023Preset.maskable, padding: 0, resizeOptions: white },
    apple: { ...minimal2023Preset.apple, padding: 0, resizeOptions: white },
  },
  images: ['public/icon.svg'],
})
