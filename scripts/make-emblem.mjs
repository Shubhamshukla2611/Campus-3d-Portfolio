// Sets the university logo on a pale disc for the board above the gate.
// Usage: node scripts/make-emblem.mjs <logo.png>
import sharp from 'sharp'

const size = 1024
// The round picture sits low in the logo, with the motto arched over it. These centre the disc on the picture.
const logoWidth = 890
const [cx, cy] = [0.4978, 0.5707]
const logo = await sharp(process.argv[2]).resize(logoWidth).png().toBuffer({ resolveWithObject: true })
const disc = Buffer.from(`<svg width="${size}" height="${size}"><rect width="100%" height="100%" fill="#f6f2e8"/><circle cx="512" cy="512" r="500" fill="#f6f2e8" stroke="#97191f" stroke-width="16"/></svg>`)
await sharp(disc)
  .composite([{ input: logo.data, left: Math.round(size / 2 - logoWidth * cx), top: Math.round(size / 2 - logo.info.height * cy) }])
  .webp({ quality: 90 })
  .toFile('public/textures/emblem.webp')
