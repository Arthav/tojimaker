import sharp from 'sharp'
import { join } from 'node:path'
import { mkdir } from 'node:fs/promises'

const source = process.argv[2]
const out = 'public/art'
await mkdir(out, { recursive: true })
const load = (name) => sharp(join(source, name + '.png'))
const webp = (pipeline, name) => pipeline.webp({ quality: 88 }).toFile(join(out, name + '.webp'))
for (const name of ['hero', 'run', 'strong']) {
  await webp(load(name), name)
}
const builds = ['lean', 'athletic', 'power']
for (const [file, names] of [
  ['extra', ['upper', 'core', 'legs']],
  ['extra2', ['tempo', 'flow']],
]) {
  const { width, height } = await load(file).metadata()
  const step = Math.floor(height / names.length)
  for (const [i, name] of names.entries()) {
    await webp(load(file).extract({ left: 0, top: step * i + 3, width, height: step - 6 }), name)
  }
}
for (const [style, name] of ['build', 'build2'].entries()) {
  const { width, height } = await load(name).metadata()
  const w = Math.floor(width / 3)
  for (const [n, build] of builds.entries()) {
    const rect = { left: n * w + 4, top: 0, width: w - 8, height }
    await webp(load(name).extract(rect).resize(580), build + style)
    const face = {
      left: rect.left + Math.floor(w * (n === 0 ? 0.33 : 0.18)),
      top: 0,
      width: Math.floor(w * 0.62),
      height: Math.floor(w * 0.62),
    }
    await webp(load(name).extract(face).resize(160), build + style + '-avatar')
  }
}
