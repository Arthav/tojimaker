import { readdir, readFile, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'

// Pin the complete shell to a build. Keep tab versions together until the old worker retires.
const files = []
async function collect(dir) {
  for (const file of await readdir(dir, { withFileTypes: true })) {
    const path = dir + '/' + file.name
    if (file.isDirectory()) await collect(path)
    else if (file.name !== 'sw.js') files.push(path)
  }
}
await collect('dist')
const digest = createHash('sha256')
for (const path of files.sort()) {
  digest.update(path)
  digest.update(await readFile(path))
}
const precache = files.map((p) => (p === 'dist/index.html' ? '/' : p.slice(4)))
const source = `const name = 'tojimaker-${digest.digest('hex').slice(0, 18)}'
const paths = ${JSON.stringify(precache)}
self.addEventListener('install', event => {
  event.waitUntil(caches.open(name).then(store => store.addAll(paths.map(url => new Request(url,{cache:'reload'})))))
})
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith('tojimaker-') && key !== name) await caches.delete(key)
    }
    await self.clients.claim()
  })())
})
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url)
  if (event.request.method !== 'GET' || url.origin !== location.origin) return
  const path = url.pathname === '/index.html' ? '/' : url.pathname
  if (!paths.includes(path)) return
  event.respondWith(caches.open(name).then(async store => (await store.match(path)) || fetch(event.request)))
})
`
await writeFile('dist/sw.js', source)
console.log('Offline shell ready (' + precache.length + ' files).')
