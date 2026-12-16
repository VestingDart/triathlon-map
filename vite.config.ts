import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import { fileURLToPath, URL } from 'node:url';

// Relative base: the build runs from any sub-path (GitHub Pages, Netlify, file share …)
export default defineConfig({
  base: './',
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false,
      includeAssets: ['icons/*.png', 'icons/*.svg', 'favicon.svg'],
      manifest: {
        name: 'TriAtlas – Triathlon All-in-One',
        short_name: 'TriAtlas',
        description:
          'Rennkarte, Radstrecken, 3D-Gelände, Saisonplanung, Rechner, Race-Day-Checkliste und mehr – alles für Triathleten.',
        lang: 'de',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'any',
        background_color: '#04070d',
        theme_color: '#04070d',
        categories: ['sports', 'health', 'navigation'],
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,woff,woff2,png,svg,json,webmanifest}'],
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
        navigateFallback: 'index.html',
        runtimeCaching: [
          {
            // Vector + raster basemap tiles, styles, sprites, glyphs
            urlPattern: ({ url }) =>
              /(cartocdn\.com|openstreetmap\.(org|fr)|opentopomap\.org|arcgisonline\.com|tile-cyclosm)/.test(url.host),
            handler: 'CacheFirst',
            options: {
              cacheName: 'triatlas-basemap',
              expiration: { maxEntries: 4000, maxAgeSeconds: 60 * 60 * 24 * 30 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            // Terrain (DEM) tiles
            urlPattern: ({ url }) => url.host.includes('elevation-tiles-prod'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'triatlas-terrain',
              expiration: { maxEntries: 3000, maxAgeSeconds: 60 * 60 * 24 * 90 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 2500,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('maplibre-gl')) return 'maplibre';
            if (id.includes('postprocessing')) return 'three-fx';
            if (id.includes('@react-three') || id.includes('three-stdlib') || id.includes('troika')) return 'r3f';
            if (/node_modules[\\/]three[\\/]/.test(id)) return 'three';
            if (id.includes('motion') || id.includes('framer')) return 'motion';
            if (id.includes('react')) return 'react';
          }
        },
      },
    },
  },
  server: { host: true, port: 5173 },
});
