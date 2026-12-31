import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  root: __dirname,
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      workbox: {
        globPatterns: ["**/*.{html,js,css,svg,ico,png,woff2,json}"],
        // Module IA (réservé à 2 administrateurs) : chargé à la demande au lieu d'être
        // téléchargé par chaque téléphone à chaque mise à jour.
        // Gestion de projets (comptes autorisés seulement) : même principe, pas de téléchargement sur chaque téléphone.
        globIgnores: ["**/AIIntelligence-*.js", "**/pdf-*.js", "**/ProjectsModule-*.{js,css}", "**/ProjectDetail-*.{js,css}", "**/Plan3D-*.js"],
        navigateFallback: "/index.html",
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        importScripts: ["/push-sw.js"]
      },
      includeAssets: [
        "/manifest.json",
        "/icons/**/*"
      ],
      manifest: {
        name: "SOPHAL GMAO — Engineering Management System",
        short_name: "SOPHAL GMAO",
        description: "SOPHAL GMAO — Engineering Management System. Engineering Excellence. Industrial Performance.",
        start_url: "/",
        display: "standalone",
        orientation: "portrait",
        background_color: "#101827",
        theme_color: "#17263c",
        lang: "fr",
        scope: "/",
        categories: ["productivity", "utilities", "business"],
        icons: [
          {
            src: "/icons/icon-72x72.svg",
            sizes: "72x72",
            type: "image/svg+xml",
            purpose: "any"
          },
          {
            src: "/icons/icon-96x96.svg",
            sizes: "96x96",
            type: "image/svg+xml",
            purpose: "any"
          },
          {
            src: "/icons/icon-128x128.svg",
            sizes: "128x128",
            type: "image/svg+xml",
            purpose: "any"
          },
          {
            src: "/icons/icon-144x144.svg",
            sizes: "144x144",
            type: "image/svg+xml",
            purpose: "any"
          },
          {
            src: "/icons/icon-152x152.svg",
            sizes: "152x152",
            type: "image/svg+xml",
            purpose: "any"
          },
          {
            src: "/icons/icon-192x192.svg",
            sizes: "192x192",
            type: "image/svg+xml",
            purpose: "any"
          },
          {
            src: "/icons/icon-384x384.svg",
            sizes: "384x384",
            type: "image/svg+xml",
            purpose: "any"
          },
          {
            src: "/icons/icon-512x512.svg",
            sizes: "512x512",
            type: "image/svg+xml",
            purpose: "any"
          },
          {
            src: "/icons/maskable-icon.svg",
            sizes: "512x512",
            type: "image/svg+xml",
            purpose: "maskable"
          },
          {
            src: "/icons/apple-touch-icon.svg",
            sizes: "180x180",
            type: "image/svg+xml"
          }
        ],
        shortcuts: [
          {
            name: "Accueil",
            short_name: "Accueil",
            url: "/?module=accueil",
            icons: [{ "src": "/icons/icon-192x192.svg", "sizes": "192x192" }]
          },
          {
            name: "Saisie panne",
            short_name: "Saisie",
            url: "/?module=saisie",
            icons: [{ "src": "/icons/icon-192x192.svg", "sizes": "192x192" }]
          },
          {
            name: "Liste pannes",
            short_name: "Pannes",
            url: "/?module=liste",
            icons: [{ "src": "/icons/icon-192x192.svg", "sizes": "192x192" }]
          },
          {
            name: "Maintenance préventive",
            short_name: "PM",
            url: "/?module=pm",
            icons: [{ "src": "/icons/icon-192x192.svg", "sizes": "192x192" }]
          }
        ]
      }
    })
  ],
  build: {
    outDir: "dist",
    rollupOptions: {
      output: {
        // React et les icônes changent rarement : fichiers séparés, gardés en cache
        // par le téléphone/PC d'une mise à jour à l'autre.
        manualChunks(id) {
          if (/node_modules[\\/](react|react-dom|scheduler)[\\/]/.test(id)) return "vendor-react";
          if (/node_modules[\\/]lucide-react[\\/]/.test(id)) return "vendor-icons";
        }
      }
    }
  },
  server: {
    host: true,
    port: 5173,
    allowedHosts: true,
    proxy: { "/api": "http://localhost:5178" }
  }
});
