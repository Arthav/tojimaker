import { readdir, readFile, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'

// Install the whole build before activating. Never force a reload during a workout.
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
  event.waitUntil((async () => {
    const store = await caches.open(name)
    // Give active exercises priority over the rest of the offline library.
    const media = paths.filter(url=>/\\.(mp4|webp|wav)$/.test(url)||url.startsWith('/assets/libraryPreviews-'))
    await store.addAll(paths.filter(url=>!media.includes(url)).map(url=>new Request(url,{cache:'no-cache'})))
    const queue = media.sort((a,b)=>Number(a.endsWith('.mp4'))-Number(b.endsWith('.mp4')))
    async function fill() {
      while(queue.length) {
        const request = new Request(queue.shift(),{priority:'low',cache:'no-cache'})
        try {
          await store.add(request)
        } catch {
          // An interrupted download gets another chance without purging a working install.
          await store.add(request)
        }
      }
    }
    await Promise.all([fill(),fill()])
    await self.skipWaiting()
  })())
})
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith('tojimaker-') && key !== name) await caches.delete(key)
    }
    await self.clients.claim()
  })())
})
// Native mobile players seek with byte ranges, including while offline.
async function serve(request, path) {
  const item=await (await caches.open(name)).match(path)
  if(!item)return fetch(request)
  const range=request.headers.get('range')
  if(!range || !path.endsWith('.mp4'))return item
  const parts=/^bytes=([0-9]*)-([0-9]*)$/.exec(range)
  if(!parts)return item
  const file=await item.blob()
  const start=parts[1]?Number(parts[1]):Math.max(0,file.size-Number(parts[2]))
  const end=parts[1] && parts[2]? Math.min(file.size-1,Number(parts[2])) : file.size-1
  if(start>end || start>=file.size) return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+file.size}})
  return new Response(file.slice(start,end+1,'video/mp4'),{status:206,headers:{
    'Accept-Ranges':'bytes','Content-Type':'video/mp4','Content-Length':String(end-start+1),
    'Content-Range':'bytes '+start+'-'+end+'/'+file.size
  }})
}
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url)
  if (event.request.method !== 'GET' || url.origin !== location.origin) return
  const path = url.pathname === '/index.html' ? '/' : url.pathname
  if (!paths.includes(path)) return
  event.respondWith(serve(event.request,path))
})
`
await writeFile('dist/sw.js', source)
console.log('Offline shell ready (' + precache.length + ' files).')
