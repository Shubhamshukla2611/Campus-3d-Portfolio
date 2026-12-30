// Downloads CC0 materials from polyhaven.com. Usage: npm run assets:textures
import { mkdir } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import sharp from 'sharp'

const root = resolve(import.meta.dirname, '../public')
const textures = {
  asphalt: 'asphalt_04',
  concrete: 'concrete_floor_02',
  plaster: 'painted_plaster_wall',
  grass: 'leafy_grass',
  bark: 'palm_bark',
  wood: 'oak_veneer_01',
}
const maps = { color: 'Diffuse', normal: 'nor_gl' }
const headers = { 'User-Agent': 'Mozilla/5.0' }

const get = async (url, attempts = 5) => {
  for (let i = 1; ; i++) {
    try {
      const res = await fetch(url, { headers })
      if (!res.ok) throw new Error(`${res.status} ${url}`)
      return Buffer.from(await res.arrayBuffer())
    } catch (error) {
      if (i === attempts) throw error
    }
  }
}
const getJson = async (url) => JSON.parse(await get(url))

await mkdir(join(root, 'textures'), { recursive: true })
await mkdir(join(root, 'textures-phone'), { recursive: true })

for (const [name, id] of Object.entries(textures)) {
  const files = await getJson(`https://api.polyhaven.com/files/${id}`)
  await Promise.all(
    Object.entries(maps).map(async ([kind, key]) => {
      const source = await get(files[key]['1k'].jpg.url)
      await sharp(source).webp({ quality: kind === 'normal' ? 85 : 78 }).toFile(join(root, `textures/${name}-${kind}.webp`))
      // Phones get the relief in half the size.
      if (kind === 'normal') await sharp(source).resize(512).webp({ quality: 85 }).toFile(join(root, `textures-phone/${name}-${kind}.webp`))
    }),
  )
  console.log(name)
}
