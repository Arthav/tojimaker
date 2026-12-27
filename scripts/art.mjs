import sharp from 'sharp'
import { join } from 'node:path'
import { mkdir } from 'node:fs/promises'

const source = process.argv[2]
const out = 'public/art'
await mkdir(out, { recursive: true })
// Render the installed app icon from the same mark as the launch screen.
for (const size of [192, 512]) {
  const mark = await sharp('public/mark.svg', { density: 576 })
    .resize(Math.round((size * 2) / 3))
    .png()
    .toBuffer()
  await sharp({ create: { width: size, height: size, channels: 3, background: '#050b19' } })
    .composite([{ input: mark }])
    .png()
    .toFile('public/icon-' + size + '.png')
}
const load = (name) => sharp(join(source, name + '.png'))
const webp = (pipeline, name, quality = 88) =>
  pipeline.webp({ quality }).toFile(join(out, name + '.webp'))
const builds = ['lean', 'athletic', 'power']
// Keep the full-resolution art sheets out of the offline cache.
await webp(load('moon-gate').resize({ width: 1440, withoutEnlargement: true }), 'moon-gate', 73)
await webp(
  load('moon-gate-mobile').resize({ width: 820, withoutEnlargement: true }),
  'moon-gate-mobile',
  70,
)
// Each illustration on this sheet is a wide, independent scene.
await webp(load('victory').resize({ width: 1240 }), 'victory')
const artifacts = load('artifacts')
const { width, height } = await artifacts.metadata()
const band = height / 3
for (const [row, name] of ['sword', 'potions', 'medal'].entries()) {
  const rect = { left: 0, top: Math.round(row * band) + 2, width, height: Math.floor(band) - 4 }
  await webp(artifacts.clone().extract(rect).resize({ width: 960 }), name)
}
// Each workout cover occupies one quadrant. Trim the shared edges before resizing.
for (const [i, names] of [
  ['hero', 'run', 'strong', 'upper'],
  ['core', 'legs', 'tempo', 'flow'],
].entries()) {
  const sheet = load('covers' + i)
  const { width, height } = await sheet.metadata()
  for (const [n, id] of names.entries()) {
    const rect = {
      left: Math.round(((n % 2) * width) / 2) + 4,
      top: Math.round((Math.floor(n / 2) * height) / 2) + 4,
      width: Math.floor(width / 2) - 8,
      height: Math.floor(height / 2) - 8,
    }
    await webp(sheet.clone().extract(rect).resize({ width: 740, withoutEnlargement: true }), id)
  }
}
for (const style of [0, 1]) {
  const sheet = load('awakening' + style)
  const { width, height } = await sheet.metadata()
  const third = width / 3
  for (const [i, build] of builds.entries()) {
    const rect = { left: Math.round(i * third) + 4, top: 0, width: Math.floor(third) - 8, height }
    await webp(sheet.clone().extract(rect), 'awakening-' + build + style, 75)
    // Match the small profile and wardrobe images to the selected starter.
    const face = { left: rect.left + [157, 139, 154][i], top: [78, 50, 0][i], width: 405, height: 405 }
    await webp(sheet.clone().extract(face).resize(160), build + style + '-avatar')
  }
}
for (const [style, name] of ['build', 'build2'].entries()) {
  const { width, height } = await load(name).metadata()
  const w = Math.floor(width / 3)
  for (const [n, build] of builds.entries()) {
    const rect = { left: n * w + 4, top: 0, width: w - 8, height }
    await webp(load(name).extract(rect).resize(580), build + style)
  }
}
