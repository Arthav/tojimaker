import { defineConfig, type UserConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readdir } from 'node:fs/promises'
import sharp from 'sharp'

// Tiny copies of the actual art travel with the UI, independent of the media server.
async function previews() {
  const images: Record<string, string> = {}
  for (const folder of ['art', 'demos', 'skills', 'evolution']) {
    const files = await readdir('public/' + folder)
    await Promise.all(
      files
        .filter((file) => file.endsWith('.webp'))
        .map(async (file) => {
          const url = '/' + folder + '/' + file
          const width = file.startsWith('awakening-')
            ? 72
            : folder === 'demos'
              ? 156
              : folder === 'art'
                ? 48
                : 28
          const thumb = await sharp('public' + url)
            .resize(width)
            .webp({ quality: folder === 'demos' ? 44 : 36 })
            .toBuffer()
          images[url] = 'data:image/webp;base64,' + thumb.toString('base64')
        }),
    )
  }
  const entries = Object.entries(images).sort()
  const opening = ([url]: [string, string]) => url.startsWith('/art/awakening-')
  return {
    __PORTRAITS__: JSON.stringify(Object.fromEntries(entries.filter(opening))),
    __LIBRARY_PREVIEWS__: JSON.stringify(Object.fromEntries(entries.filter((entry) => !opening(entry)))),
  }
}

export default defineConfig(async ({ isPreview }): Promise<UserConfig> => ({
  // Cache the backup validator separately from changes to the training engine and UI.
  build: { rollupOptions: { output: { manualChunks: { validation: ['zod'] } } } },
  plugins: [
    react(),
    {
      name: 'paint-launch-first',
      apply: 'build',
      // A stylesheet in the head blocks even the self-contained launch screen.
      // Leave the script in the head to fetch it in parallel with the theme.
      transformIndexHtml(html) {
        const styles = html.match(/<link rel="stylesheet"[^>]*>/g)
        if (!styles) return html
        return html
          .replace(/<link rel="stylesheet"[^>]*>/g, '')
          .replace('</body>', styles.join('\n') + '\n</body>')
      },
    },
  ],
  define: isPreview ? {} : await previews(),
}))
