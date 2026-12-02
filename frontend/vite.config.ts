import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const useSuppliedFont = env.AYU_LICENSED_WEBFONT !== 'false';
  const backend = env.AYU_BACKEND_URL || 'http://127.0.0.1:3001';
  const proxy = { '^/api(?:/(?!dev(?:/|$))|$)': { target: backend, changeOrigin: false } };
  return {
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'ayu-local-dev-only',
        configureServer(server) {
          server.middlewares.use((request, response, next) => {
            if (
              request.url?.startsWith('/api/dev/') &&
              !['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(request.socket.remoteAddress ?? '')
            ) {
              response.writeHead(403).end();
            } else next();
          });
        },
      },
    ],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
        'ayu-heading-font.css': fileURLToPath(
          new URL(
            useSuppliedFont ? './src/styles/supplied-font.css' : './src/styles/fallback-font.css',
            import.meta.url,
          ),
        ),
      },
    },
    server: {
      proxy: {
        '/api/dev/speech': { target: backend, changeOrigin: false },
        '/api/dev/ayu': { target: backend, changeOrigin: false },
        ...proxy,
      },
      strictPort: true,
    },
    preview: { proxy },
  };
});
