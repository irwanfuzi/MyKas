import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import path from 'path';

const BUILD_ID =
  process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 12) ||
  process.env.CF_PAGES_COMMIT_SHA?.slice(0, 12) ||
  `build-${Date.now()}`;

function emitVersionJsonPlugin(buildId: string): Plugin {
  return {
    name: 'mykas-emit-version-json',
    generateBundle(_options, bundle) {
      const encoder = new TextEncoder();
      let appBytes = 0;
      let fullBundleBytes = 0;

      for (const item of Object.values(bundle)) {
        if (item.type === 'chunk' && item.fileName.endsWith('.js')) {
          const size = encoder.encode(item.code).byteLength;
          fullBundleBytes += size;
          if (!item.fileName.includes('vendor-')) {
            appBytes += size;
          }
        } else if (item.type === 'asset' && item.fileName.endsWith('.css')) {
          const raw =
            typeof item.source === 'string'
              ? encoder.encode(item.source).byteLength
              : item.source.byteLength;
          fullBundleBytes += raw;
          appBytes += raw;
        }
      }

      const totalBytes = appBytes > 0 ? appBytes : fullBundleBytes;

      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: JSON.stringify({ buildId, totalBytes, fullBundleBytes })
      });
    }
  };
}

export default defineConfig({
  define: {
    __APP_BUILD_ID__: JSON.stringify(BUILD_ID)
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          const normId = id.replace(/\\/g, '/');
          if (!normId.includes('/node_modules/')) return undefined;
          if (normId.includes('/firebase/') || normId.includes('/@firebase/')) {
            return 'vendor-firebase';
          }
          if (
            normId.includes('/react/') ||
            normId.includes('/react-dom/') ||
            normId.includes('/scheduler/')
          ) {
            return 'vendor-react';
          }
          if (normId.includes('/lucide-react/')) {
            return 'vendor-icons';
          }
          if (normId.includes('/@capacitor/')) {
            return 'vendor-capacitor';
          }
          return undefined;
        }
      }
    }
  },
  plugins: [
    react(),
    tailwindcss(),
    emitVersionJsonPlugin(BUILD_ID),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['favicon.ico', 'apple-touch-icon.png'],
      manifest: {
        name: 'MyKas - Own Your Money',
        short_name: 'MyKas',
        description:
          'Aplikasi pencatatan dan pengelolaan keuangan pribadi yang bersih dan intuitif.',
        theme_color: '#730217',
        background_color: '#FAFAFA',
        display: 'standalone',
        orientation: 'portrait',
        scope: '/',
        start_url: '/',
        icons: [
          {
            src: '/images/mykas/logo/icon-192.png',
            sizes: '192x192',
            type: 'image/png'
          },
          {
            src: '/images/mykas/logo/icon-512.png',
            sizes: '512x512',
            type: 'image/png'
          },
          {
            src: '/images/mykas/logo/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable'
          }
        ]
      },
      workbox: {
        cleanupOutdatedCaches: true,
        // clientsClaim: true agar cache gambar CacheFirst langsung aktif sejak kunjungan pertama,
        // sementara skipWaiting: false menjaga pembaruan tetap 100% manual via tombol Perbarui.
        clientsClaim: true,
        skipWaiting: false,
        dontCacheBustURLsMatching: /\/assets\//,
        ignoreURLParametersMatching: [
          /^utm_/,
          /^fbclid$/,
          /^_mk_upd$/,
          /^_mk_recover$/
        ],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [
          /^\/version\.json/,
          /^\/assets\//,
          /^\/images\//,
          /^\/sounds\//,
          /^\/sw\.js/,
          /^\/manifest\.webmanifest/
        ],
        globPatterns: ['**/*.{js,css,html,ico,woff2}'],
        globIgnores: ['**/version.json', '**/images/mykas/**', '**/_headers'],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname === '/version.json',
            handler: 'NetworkOnly'
          },
          {
            urlPattern: ({ url }) => url.pathname.startsWith('/images/mykas/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'mykas-static-images-v1',
              expiration: {
                maxEntries: 250,
                maxAgeSeconds: 60 * 60 * 24 * 365
              },
              cacheableResponse: {
                statuses: [0, 200]
              }
            }
          },
          {
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'mykas-google-fonts-css-v1',
              expiration: {
                maxEntries: 10,
                maxAgeSeconds: 60 * 60 * 24 * 365
              },
              cacheableResponse: {
                statuses: [0, 200]
              }
            }
          },
          {
            urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'mykas-google-fonts-woff-v1',
              expiration: {
                maxEntries: 10,
                maxAgeSeconds: 60 * 60 * 24 * 365
              },
              cacheableResponse: {
                statuses: [0, 200]
              }
            }
          }
        ]
      }
    })
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src')
    }
  }
});
