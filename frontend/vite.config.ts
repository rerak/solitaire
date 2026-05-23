import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['logo.png', 'favicon.ico'],
      manifest: {
        name: 'Rerak Game Land',
        short_name: 'Rerak',
        description: '솔리테어 · 테트리스 · 2048 · 벽돌깨기 · FreeCell · 윷놀이 — 친구와 데일리 챌린지로 경쟁하는 게임 모음',
        theme_color: '#0f172a',
        background_color: '#0f172a',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        icons: [
          { src: '/logo.png', sizes: '192x192', type: 'image/png' },
          { src: '/logo.png', sizes: '512x512', type: 'image/png' },
          { src: '/logo.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
        ],
      },
      workbox: {
        // API 호출은 캐시하지 않음 (실시간 데이터). 정적 자산만 캐시.
        navigateFallbackDenylist: [/^\/api/, /^\/ws/],
        runtimeCaching: [
          {
            urlPattern: ({ request }) => request.destination === 'image',
            handler: 'CacheFirst',
            options: {
              cacheName: 'images',
              expiration: { maxEntries: 60, maxAgeSeconds: 60 * 60 * 24 * 30 },
            },
          },
        ],
      },
    }),
  ],
  server: {
    proxy: {
      // /api/* 요청은 FastAPI 백엔드로 포워딩 (CORS 회피, 동일 출처 유지)
      '/api': {
        target: 'http://localhost:8000',
        changeOrigin: true,
      },
      // 윷놀이 멀티플레이용 WebSocket — 같은 백엔드의 /ws/* 로
      '/ws': {
        target: 'ws://localhost:8000',
        ws: true,
        changeOrigin: true,
      },
    },
  },
})
