import { build } from 'esbuild'
import { mkdir, readFile, readdir, copyFile, writeFile } from 'node:fs/promises'

// Only browser assets go in public. The game engine and full decks stay on the server.
await mkdir('public', { recursive: true })
for (const f of await readdir('static')) {
  if (/\.(png|webp|woff2|css|svg)$/.test(f) || f === 'ward.js')
    await copyFile('static/' + f, 'public/' + f)
}
for (const f of ['lobby.webp','lobby.css','lobby.js']) await copyFile(f, 'public/' + f)
await copyFile('lobby.html','public/index.html')
const doctor = await readFile('static/index.html','utf8')
await writeFile('public/doctor.html', doctor.replace(' data-local="true"', ''))
const playlist = {}
for (const genre of ['songs','announcements']) {
  const dir = 'audio/' + genre + '/'
  await mkdir('public/' + dir, { recursive:true })
  playlist[genre] = []
  for (const f of await readdir(dir, {withFileTypes:true})) {
    if (!f.isFile() || !/\.(mp3|wav|ogg|m4a)$/i.test(f.name)) continue
    await copyFile(dir + f.name, 'public/' + dir + f.name)
    playlist[genre].push('/' + dir + encodeURIComponent(f.name))
  }
}
await writeFile('public/playlist.json', JSON.stringify(playlist))
await build({entryPoints:['client/game.ts'],outfile:'public/game.js',bundle:true,format:'esm',
  external:['./ward.js'],target:'es2022',minify:true})
// Ship the driver with the engine so the function has no runtime npm imports.
await build({
  stdin: {
    contents: "export { handle } from './server/api.ts'; export { neon } from '@neondatabase/serverless'",
    resolveDir: process.cwd()
  },
  outfile:'room-engine.mjs',bundle:true,
  format:'esm',platform:'node',target:'node22'})
const { handle, neon } = await import('./room-engine.mjs')
if (typeof handle !== 'function' || typeof neon !== 'function') throw Error('Missing room dependencies')
await import('./api/room.js')
console.log('Bad Lobby ready:',playlist.songs.length,'songs,',playlist.announcements.length,'announcements')
