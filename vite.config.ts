import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const serverMode = loadEnv(mode, process.cwd(), 'VITE_').VITE_WORKSPACE_MODE === 'server';
  return {
    plugins: [react()],
    server: {
      port: 5173,
      host: true,
      proxy: {
        '/api/workspace': 'http://127.0.0.1:5176',
        '/api/tickets': serverMode ? 'http://127.0.0.1:5176' : 'http://127.0.0.1:5175',
        '/api': {
          target: serverMode ? 'http://127.0.0.1:5176' : 'http://127.0.0.1:5174',
          changeOrigin: true,
        },
      },
    },
  };
});
