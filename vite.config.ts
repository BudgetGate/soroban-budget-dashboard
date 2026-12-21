/// <reference types="vitest" />
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import type { Plugin } from 'vite'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

// The response headers from vercel.json, sent by `npm run preview` too, so a local preview
// blocks what the deployed site blocks. scripts/check-headers.mjs checks the built site with them.
// As on Vercel, a path gets the headers of every rule whose source matches it, so only
// embed.html may be framed.
const vercel = JSON.parse(readFileSync(new URL('./vercel.json', import.meta.url), 'utf8')) as {
  headers: { source: string; headers: { key: string; value: string }[] }[]
}
const headerRules = vercel.headers.map(rule => ({ pattern: new RegExp(`^${rule.source}$`), headers: rule.headers }))

function vercelHeaders(): Plugin {
  return {
    name: 'vercel-headers',
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = (req.url ?? '/').split('?')[0]
        for (const rule of headerRules) {
          if (!rule.pattern.test(path)) continue
          for (const header of rule.headers) res.setHeader(header.key, header.value)
        }
        next()
      })
    },
  }
}

// Writes how much code each package adds to the build, for .github/scripts/bundle-size.mjs.
function bundleParts(): Plugin {
  return {
    name: 'bundle-parts',
    apply: 'build',
    generateBundle(_options, bundle) {
      const sizes = new Map<string, number>()
      for (const file of Object.values(bundle)) {
        if (file.type !== 'chunk') continue
        for (const [id, module] of Object.entries(file.modules)) {
          const name = /.*[\\/]node_modules[\\/]((?:@[^\\/]+[\\/])?[^\\/]+)/.exec(id)?.[1].replace('\\', '/') ?? 'this repository'
          sizes.set(name, (sizes.get(name) ?? 0) + module.renderedLength)
        }
      }
      mkdirSync('node_modules/.tmp', { recursive: true })
      writeFileSync('node_modules/.tmp/bundle-parts.json', JSON.stringify([...sizes].sort((a, b) => b[1] - a[1])))
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), bundleParts(), vercelHeaders()],
  build: {
    rollupOptions: {
      // The dashboard, and the read-only chart page that may be framed (#196).
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        embed: resolve(import.meta.dirname, 'embed.html'),
      },
      output: {
        manualChunks(id) {
          if (/[\\/]node_modules[\\/]recharts[\\/]/.test(id)) {
            return 'recharts'
          }
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    // `npm run test:coverage` (CI) prints a summary for the app code; the tests are not counted.
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/**/*.test.{ts,tsx}', 'src/main.tsx'],
      reporter: ['text-summary', 'text'],
    },
  },
})
