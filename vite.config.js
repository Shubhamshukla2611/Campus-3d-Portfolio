import { readdirSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { createServer, defineConfig } from 'vite'

// Has the browser fetch the campus and its files along with the page, instead of only once the first script runs. The
// opening picture and the script go ahead of them.
function fetchEarly() {
  let base = '/'
  return {
    name: 'fetch-early',
    configResolved: (config) => {
      base = config.base
    },
    transformIndexHtml: {
      order: 'post',
      handler(html, { bundle }) {
        const within = (folder) => readdirSync(new URL(`./public/${folder}`, import.meta.url)).map((name) => `${folder}/${name}`)
        // Phones get the relief of the surfaces in a smaller size, see textureUrls in materials.js.
        const small = within('textures-phone')
        const either = (file) => (small.includes(file) ? '(pointer: coarse)' : small.includes(file.replace('textures/', 'textures-phone/')) ? 'not all and (pointer: coarse)' : undefined)
        // The campus is built from the models; the pictures on it may come last.
        const files = [...within('models'), ...within('fonts'), ...small, ...within('textures')]
        const campus = Object.values(bundle ?? {}).find(({ type, name }) => type === 'chunk' && name === 'WalkCanvas')
        const link = (attrs) => ({ tag: 'link', attrs, injectTo: 'head' })
        return [
          ...(campus ? [link({ rel: 'modulepreload', crossorigin: true, href: base + campus.fileName })] : []),
          ...files.map((file) => link({ rel: 'preload', as: 'fetch', crossorigin: true, fetchpriority: file.startsWith('textures') && !file.includes('emblem') ? 'low' : 'auto', href: base + file, ...(either(file) && { media: either(file) }) })),
        ]
      },
    },
  }
}

// What LinkedIn, WhatsApp and others show when the page is shared. They want full addresses, so on Vercel the page gets the
// one of the live site. Any other host: SITE_URL=https://... npm run build
function sharePreview() {
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL
  const site = (process.env.SITE_URL ?? (host ? `https://${host}` : '')).replace(/\/$/, '')
  const about = {
    'og:type': 'website',
    'og:site_name': 'Shubham Shukla',
    'og:title': 'Shubham Shukla | AI Engineer',
    'og:description': 'Walk through a 3D campus and see my work: LLM, RAG, agentic AI and computer vision systems.',
    'og:image': `${site}/preview.jpg`,
    'og:image:type': 'image/jpeg',
    'og:image:width': '1200',
    'og:image:height': '630',
    'og:image:alt': 'Shubham Shukla, AI Engineer, in front of the main gate of a 3D university campus at dusk',
    ...(site && { 'og:url': `${site}/` }),
  }
  return {
    name: 'share-preview',
    transformIndexHtml: () => [
      ...Object.entries(about).map(([property, content]) => ({ tag: 'meta', attrs: { property, content }, injectTo: 'head' })),
      { tag: 'meta', attrs: { name: 'twitter:card', content: 'summary_large_image' }, injectTo: 'head' },
      ...(site ? [{ tag: 'link', attrs: { rel: 'canonical', href: `${site}/` }, injectTo: 'head' }] : []),
    ],
  }
}

// Writes the page as it looks on arrival into index.html, see src/first.jsx.
function drawFirst() {
  let base = '/'
  let dev = null
  const draw = async (server) => (await server.ssrLoadModule('/src/first.jsx')).first()
  return {
    name: 'draw-first',
    configResolved: (config) => {
      base = config.base
    },
    configureServer: (server) => {
      dev = server
    },
    transformIndexHtml: {
      order: 'post',
      async handler(html, { bundle }) {
        let page
        if (dev) page = await draw(dev)
        else {
          // With a cache of its own, or it would upset a dev server that is running.
          const server = await createServer({ configFile: false, base, cacheDir: 'node_modules/.vite-first', plugins: [react()], appType: 'custom', server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true }, logLevel: 'error' })
          page = await draw(server)
          await server.close()
          // Files have other names once they are built.
          for (const file of Object.values(bundle)) {
            for (const source of file.originalFileNames ?? []) page.html = page.html.replaceAll(`${base}${source}`, base + file.fileName)
          }
          // The scripts wait until the browser has painted the page once. A page in the background is not painted.
          html = html.replace(/<script type="module" crossorigin src="([^"]+)"><\/script>/, '<link rel="modulepreload" crossorigin href="$1">')
          page.start = `{let go=()=>{go=()=>{};import('${RegExp.$1}')};requestAnimationFrame(()=>requestAnimationFrame(()=>go()));setTimeout(()=>go(),600)}`
          if (page.html.includes(`${base}src/`)) throw new Error('index.html would point to a file that is not in the build.')
        }
        return {
          html: html.replace('<div id="root"></div>', () => `<div id="root">${page.html}</div>`),
          tags: [{ tag: 'script', children: page.script, injectTo: 'head-prepend' }, ...(page.start ? [{ tag: 'script', children: page.start, injectTo: 'body' }] : [])],
        }
      },
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), sharePreview(), fetchEarly(), drawFirst()],
})
