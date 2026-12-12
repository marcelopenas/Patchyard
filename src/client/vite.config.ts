import { fileURLToPath } from 'node:url'
import { cloudflare } from '@cloudflare/vite-plugin'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      workbox: {
        // Never serve the SPA shell for API or Cloudflare routes. In particular
        // the GitHub OAuth callback must reach the Worker, not the router.
        navigateFallbackDenylist: [/^\/api\//, /^\/cdn-cgi\//, /^\/health$/],
      },
      manifest: {
        name: 'OSS Security Matchmaker',
        short_name: 'Patchyard',
        description:
          'Matches open-source projects that need security help with security engineers who want to contribute and earn verifiable recognition.',
        theme_color: '#fcfcfa',
        background_color: '#f2f2ef',
      },
    }),
    cloudflare({
      viteEnvironment: { name: 'worker' },
      configPath: fileURLToPath(new URL('../worker/wrangler.toml', import.meta.url)),
      persistState: {
        path: fileURLToPath(new URL('../worker/.wrangler/state', import.meta.url)),
      },
    }),
  ],
  environments: {
    client: {
      build: {
        rollupOptions: {
          output: {
            manualChunks: {
              react: ['react', 'react-dom'],
              tanstack: [
                '@tanstack/react-router',
                '@tanstack/react-query',
                '@tanstack/react-table',
                '@tanstack/react-virtual',
              ],
            },
          },
        },
      },
    },
    worker: { build: { sourcemap: true } },
  },
  server: {
    host: true,
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    outDir: '../../dist',
    sourcemap: false,
    chunkSizeWarningLimit: 900,
  },
})
