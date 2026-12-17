import { defineConfig, loadEnv, type ViteDevServer } from 'vite';
import react from '@vitejs/plugin-react';

function handleModuleDirectivesPlugin() {
  return {
    name: 'handle-module-directives-plugin',
    transform(code: string, id: string) {
      if (id.includes('@vkontakte/icons')) {
        code = code.replace(/"use-client";?/g, '');
      }
      return { code };
    },
  };
}

// Avoid browser cache read failures when Vite revalidates stale local assets.
// This plugin only runs in dev: requests always receive a fresh response body.
function disableDevCacheValidatorsPlugin() {
  return {
    name: 'disable-dev-cache-validators',
    apply: 'serve' as const,
    configureServer(server: ViteDevServer) {
      server.middlewares.use((request, _response, next) => {
        if (!request.url?.startsWith('/api/')) {
          delete request.headers['if-none-match'];
          delete request.headers['if-modified-since'];
        }
        next();
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const proxyTarget = loadEnv(mode, process.cwd(), '').BACKEND_PROXY_TARGET;
  const proxy = proxyTarget
    ? {
        '/api/progress': { target: proxyTarget, changeOrigin: true },
        '/api/moderation': { target: proxyTarget, changeOrigin: true },
        '/api/leaderboards': { target: proxyTarget, changeOrigin: true },
        '/api/shop': { target: proxyTarget, changeOrigin: true },
      }
    : undefined;

  return {
    server: {
      allowedHosts: ['.e2b.app'],
      headers: { 'Cache-Control': 'no-store' },
      ...(proxy ? { proxy } : {}),
    },
    base: './',
    plugins: [
      react(),
      handleModuleDirectivesPlugin(),
      disableDevCacheValidatorsPlugin(),
    ],
    build: {
      outDir: 'build',
      target: 'es2020',
      minify: 'esbuild',
      sourcemap: false,
      cssCodeSplit: true,
      chunkSizeWarningLimit: 600,
      reportCompressedSize: false,
      rollupOptions: {
        output: {
          manualChunks: {
            'vendor-react': ['react', 'react-dom'],
            'vendor-vkui': ['@vkontakte/vkui', '@vkontakte/icons'],
            'vendor-vk': ['@vkontakte/vk-bridge', '@vkontakte/vk-bridge-react', '@vkontakte/vk-mini-apps-router'],
          },
        },
      },
    },
  };
});
