import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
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
