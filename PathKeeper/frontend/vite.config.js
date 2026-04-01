import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // Backend URL for /api proxy.
  // Priority: VITE_BACKEND_URL > BACKEND_URL > default (backend-mongo:5050)
  // PowerShell examples:
  //   $env:VITE_BACKEND_URL="http://localhost:5050"; npm run dev
  //   $env:BACKEND_URL="http://localhost:6060"; npm run dev
  // Or create `frontend/.env.local`:
  //   VITE_BACKEND_URL=http://localhost:5050
  const env = loadEnv(mode, process.cwd(), '');
  const BACKEND_URL = env.VITE_BACKEND_URL || env.BACKEND_URL || 'http://localhost:5050';

  return {
    base: '/',
    plugins: [react()],
    server: {
      proxy: {
        '/api': {
          target: BACKEND_URL,
          changeOrigin: true,
          secure: false,
        },
      },
    },
  };
});
