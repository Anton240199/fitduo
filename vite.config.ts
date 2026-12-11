import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// Für GitHub Pages wird BASE_PATH im Workflow auf "/<repo-name>/" gesetzt.
// Lokal läuft die App unter "/".
const base = process.env.BASE_PATH || '/';

export default defineConfig({
  base,
  build: {
    rollupOptions: {
      output: {
        // Bibliotheken getrennt vom App-Code: ändern sich selten und bleiben im Cache
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (id.includes('@supabase')) return 'vendor-supabase';
          if (/[\\/]react(-dom)?[\\/]|[\\/]scheduler[\\/]/.test(id)) return 'vendor-react';
          return undefined;
        },
      },
    },
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'FitDuo',
        short_name: 'FitDuo',
        description: 'Private Fitness-App für zwei',
        lang: 'de',
        start_url: base,
        scope: base,
        display: 'standalone',
        orientation: 'portrait',
        // passend zu --bg in src/index.css
        background_color: '#F5EFE6',
        theme_color: '#F5EFE6',
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}'],
        navigateFallback: 'index.html',
        // Push-Empfang und Klick auf Mitteilungen (public/push-sw.js)
        importScripts: ['push-sw.js'],
        // Nur die App-Dateien werden gecacht. Supabase-Anfragen (andere Domain)
        // gehen immer direkt ans Netz.
      },
    }),
  ],
});
