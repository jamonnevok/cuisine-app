import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: '/cuisine-app/',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'Cuisine — à table ensemble',
        short_name: 'Cuisine',
        description: 'Les recettes et la cuisine de la famille.',
        lang: 'fr',
        theme_color: '#f5f2e9',
        background_color: '#f5f2e9',
        display: 'standalone',
        start_url: '/cuisine-app/',
        scope: '/cuisine-app/',
        icons: [
          {
            src: '/cuisine-app/icon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any maskable'
          }
        ]
      }
    })
  ]
});
