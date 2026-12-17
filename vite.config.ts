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
        description: 'Rennkarte, Radstrecken, 3D-Gelände, Saisonplanung, Rechner, Race-Day-Checkliste und mehr – alles für Triathleten.',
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
        globPatterns: ['**/*.{js,css,html,woff2}'], // icons and the manifest come from includeAssets / manifest
        // Course data (2 MB) is cached on first view instead of at install; fonts only in the
        // subsets German text needs – every browser that runs the app reads woff2.
        globIgnores: ['**/assets/courses/**', '**/*-{cyrillic,cyrillic-ext,greek,greek-ext,vietnamese}-*.woff2'],
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
        navigateFallback: 'index.html',
        runtimeCaching: [
          {
            // Race course data (terrain, track, profile): file names carry a content hash
            urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname.includes('/assets/courses/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'triatlas-courses',
              expiration: { maxEntries: 60 },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            // Vector + raster basemap tiles, styles, sprites, glyphs
            urlPattern: ({ url }) => /(cartocdn\.com|openstreetmap\.(org|fr)|opentopomap\.org|arcgisonline\.com|tile-cyclosm)/.test(url.host),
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
        // keep the race course data apart, so the service worker can cache it on demand
        chunkFileNames: (chunk) => (chunk.facadeModuleId?.includes('/data/generated/courses/') ? 'assets/courses/[name]-[hash].js' : 'assets/[name]-[hash].js'),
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
