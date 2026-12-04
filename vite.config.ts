import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

function clarityHeadScript(projectId: string) {
  return `    <script type="text/javascript">
    (function(c,l,a,r,i,t,y){
        c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};
        t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;
        y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);
    })(window, document, "clarity", "script", "${projectId}");
    </script>`
}

function faviconType(url: string): string {
  if (url.endsWith('.svg')) return 'image/svg+xml'
  if (url.endsWith('.ico')) return 'image/x-icon'
  return 'image/png'
}

function injectBrandHtml(html: string, env: Record<string, string>): string {
  const brandName = env.VITE_BRAND_NAME?.trim() || 'Upstart AEC'
  const appTitle = env.VITE_APP_TITLE?.trim() || `${brandName} ATS`
  const favicon = env.VITE_FAVICON_URL?.trim() || '/favicon.png'
  const storagePrefix = env.VITE_APP_STORAGE_PREFIX?.trim() || 'upstart_ats'
  const themeKey = `${storagePrefix}_theme_v1`

  const next = html
    .replace(/<title>.*?<\/title>/, `<title>${appTitle}</title>`)
    .replace(
      /<link rel="icon"[^>]*>/,
      `<link rel="icon" type="${faviconType(favicon)}" href="${favicon}" />`,
    )
    .replace(
      /localStorage\.getItem\('[^']*_theme_v1'\)/,
      `localStorage.getItem('${themeKey}')`,
    )

  return next
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const clarityProjectId = env.VITE_CLARITY_PROJECT_ID?.trim()

  return {
    plugins: [
      react(),
      {
        name: 'inject-brand-html',
        transformIndexHtml(html) {
          return injectBrandHtml(html, env)
        },
      },
      {
        name: 'inject-clarity-head',
        transformIndexHtml(html) {
          if (!clarityProjectId) return html
          if (html.includes('clarity.ms/tag')) return html
          return html.replace('</head>', `${clarityHeadScript(clarityProjectId)}\n  </head>`)
        },
      },
    ],
    build: {
      // Source maps make esbuild allocate large buffers per chunk; on Windows this can hit
      // VirtualAlloc errno 1455 (commit/pagefile limit) and kill the build. Enable only when needed.
      sourcemap: process.env.SOURCE_MAP === 'true',
    },
    server: {
      // Listen on all interfaces so you can open the dev app from another device (e.g. phone on same Wi‑Fi).
      host: true,
      port: 5173,
    },
  }
})
