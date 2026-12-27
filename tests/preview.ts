import { preview } from 'vite'
import type { FullConfig } from '@playwright/test'

// Keep the production preview in the test process, including on Windows.
export default async function serve(config: FullConfig) {
  const url = new URL(config.projects[0].use.baseURL!)
  const server = await preview({
    preview: { host: url.hostname, port: Number(url.port), strictPort: true },
  })
  // A second origin models the boundary between a local install and the published site.
  const other = await preview({
    preview: { host: url.hostname, port: Number(url.port) + 1, strictPort: true },
  })
  return async () => {
    await Promise.all([server.close(), other.close()])
  }
}
