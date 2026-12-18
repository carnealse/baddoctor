import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { readFile, readdir } from 'node:fs/promises'
import { networkInterfaces } from 'node:os'
import { extname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { handle, type Store } from './api'
import type { Room } from './rules'

const root = fileURLToPath(new URL('./static/', import.meta.url))
const audioTypes: Record<string, string> = {
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4',
}
const audioFiles = new Map<string, { path: string; type: string }>()

// Build the exact set of public paths from regular files, never from request input.
async function tracks(folder: 'songs' | 'announcements') {
  const dir = fileURLToPath(new URL('./audio/' + folder + '/', import.meta.url))
  const entries = await readdir(dir, { withFileTypes: true }).catch((error) => {
    if (error.code !== 'ENOENT') console.warn('Cannot read audio/' + folder, error.message)
    return []
  })
  const urls: string[] = []
  for (const entry of entries) {
    const type = audioTypes[extname(entry.name).toLowerCase()]
    if (!entry.isFile() || !type) continue
    const url = '/audio/' + folder + '/' + encodeURIComponent(entry.name)
    audioFiles.set(url, { path: resolve(dir, entry.name), type })
    urls.push(url)
  }
  return urls.sort()
}
const playlist = JSON.stringify({ songs: await tracks('songs'), announcements: await tracks('announcements') })

const rooms = new Map<string, { expires: number; room: Room }>()
const feeds = new Map<string, Set<ServerResponse>>()
const db: Store = {
  async clean() {
    for (const [k, v] of rooms) if (v.expires < Date.now()) rooms.delete(k)
  },
  async load(code) {
    const entry = rooms.get(code)
    return entry && entry.expires > Date.now() ? structuredClone(entry.room) : null
  },
  async save(r, prev) {
    if ((rooms.get(r.code)?.room.revision ?? 0) !== prev) return false
    rooms.set(r.code, { expires: Date.now() + 21600000, room: r })
    // Push a revision hint only. Each client fetches its own authenticated projection.
    for (const stream of feeds.get(r.code) || []) stream.write('data: ' + r.revision + '\n\n')
    return true
  },
}
setInterval(() => {
  db.clean()
  for (const set of feeds.values()) for (const s of set) s.write(': ping\n\n')
}, 25000).unref()
async function serve(req: IncomingMessage, res: ServerResponse) {
  const url = new URL(req.url || '/', 'http://localhost')
  if (url.pathname === '/api/menu-audio') {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache' }).end(playlist)
    return
  }
  const audio = audioFiles.get(url.pathname)
  if (audio) {
    const data = await readFile(audio.path)
    res.writeHead(200, { 'Content-Type': audio.type, 'Cache-Control': 'private, max-age=3600' }).end(data)
    return
  }
  if (url.pathname === '/api/feed') {
    const code = url.searchParams.get('code') || ''
    if (!rooms.has(code)) {
      res.writeHead(404).end()
      return
    }
    const pool = feeds.get(code) || new Set<ServerResponse>()
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' })
    res.write(': connected\n\n')
    pool.add(res)
    feeds.set(code, pool)
    res.on('close', () => {
      pool.delete(res)
      if (!pool.size) feeds.delete(code)
    })
    return
  }
  if (url.pathname === '/api/room') {
    let data = ''
    req.setEncoding('utf8')
    for await (const chunk of req) {
      data += chunk
      if (data.length > 2048) {
        res.writeHead(413).end()
        return
      }
    }
    if (req.method !== 'POST') {
      res.writeHead(405).end()
      return
    }
    const result = await handle(
      db,
      new Request('http://localhost/api/room', {
        method: 'POST',
        headers: { 'Content-Type': req.headers['content-type'] || '' },
        body: data,
      }),
    )
    res.writeHead(result.status, Object.fromEntries(result.headers)).end(await result.text())
    return
  }
  const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1)
  if (!/^[a-zA-Z0-9_-]+\.(html|js|css|svg|webp|png|woff2)$/.test(file)) {
    res.writeHead(404).end()
    return
  }
  const data = await readFile(resolve(root, file))
  const mime: Record<string, string> = {
    '.html': 'text/html',
    '.js': 'text/javascript',
    '.css': 'text/css',
    '.webp': 'image/webp',
    '.png': 'image/png',
    '.woff2': 'font/woff2',
    '.svg': 'image/svg+xml',
  }
  res.writeHead(200, { 'Content-Type': mime[extname(file)], 'Cache-Control': 'no-cache' }).end(data)
}
const port = Number(process.env.PORT || 3000)
createServer((req, res) => serve(req, res).catch(() => res.writeHead(404).end())).listen(
  port,
  process.env.HOST || '0.0.0.0',
  () => {
    console.log('Bad Doctor is open!  http://localhost:' + port)
    if (!process.env.HOST)
      for (const n of Object.values(networkInterfaces()).flat())
        if (n?.family === 'IPv4' && !n.internal)
          console.log('Same Wi-Fi:  http://' + n.address + ':' + port)
  },
)
