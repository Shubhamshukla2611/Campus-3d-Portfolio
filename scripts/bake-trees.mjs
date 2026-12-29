// Generates tree models with ez-tree and compresses them. Usage: npm run assets:trees (needs Chrome)
import { existsSync } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dedup, meshopt, prune, textureCompress } from '@gltf-transform/functions'
import { MeshoptEncoder } from 'meshoptimizer'
import puppeteer from 'puppeteer-core'
import sharp from 'sharp'
import { createServer } from 'vite'

const root = resolve(import.meta.dirname, '..')
const chrome = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/usr/bin/google-chrome',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].find((p) => p && existsSync(p))

const trees = [
  { name: 'tree-a', preset: 'Ash Medium', seed: 36330, leaves: 20, size: 3.2 },
  { name: 'tree-b', preset: 'Oak Medium', seed: 4120, leaves: 18, size: 3.2 },
  { name: 'tree-c', preset: 'Ash Medium', seed: 9071, leaves: 22, size: 3 },
]

await mkdir(join(root, 'public/models'), { recursive: true })
await MeshoptEncoder.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder })

const server = await createServer({ root, server: { port: 5199 }, logLevel: 'error' })
await server.listen()
const browser = await puppeteer.launch({ executablePath: chrome, headless: true })
try {
  const page = await browser.newPage()
  page.on('pageerror', (e) => console.error(e.message))
  await page.goto('http://localhost:5199/scripts/bake-trees.html')
  await page.waitForFunction(() => window.bakeTree, { timeout: 60000 })
  for (const tree of trees) {
    const { data, triangles, size } = await page.evaluate((t) => window.bakeTree(t), tree)
    const doc = await io.readBinary(new Uint8Array(Buffer.from(data, 'base64')))
    await doc.transform(
      dedup(),
      prune(),
      textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512], quality: 80 }),
      meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
    )
    const glb = await io.writeBinary(doc)
    const { writeFile } = await import('node:fs/promises')
    await writeFile(join(root, `public/models/${tree.name}.glb`), glb)
    console.log(tree.name, `${triangles} triangles`, `size ${size.map((v) => v.toFixed(1))}`, `${Math.round(glb.length / 1024)} KB`)
  }
} finally {
  await browser.close()
  await server.close()
}
