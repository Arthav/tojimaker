// Split the original portrait sheets into individual images for the offline app.
import sharp from 'sharp'
import { mkdir } from 'node:fs/promises'

await mkdir('public/evolution', { recursive: true })
for (const tier of ['D', 'C', 'B', 'A', 'S']) {
  const atlas = sharp('design/originals/evolution-' + tier + '.png')
  const { width, height } = await atlas.metadata()
  const side = Math.floor(width / 3)
  if (side !== height / 2) throw Error('Expected three columns and two rows')
  for (const [index, build] of ['lean', 'athletic', 'power'].entries()) {
    for (const style of [0, 1]) {
      await atlas
        .clone()
        .extract({ left: index * side + 5, top: style * side + 5, width: side - 10, height: side - 10 })
        .webp({ quality: 87 })
        .toFile('public/evolution/' + build + style + '-' + tier + '.webp')
    }
  }
}
