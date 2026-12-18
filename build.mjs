import { exportDoctor } from './export-models.mjs'
import { build } from 'esbuild'
import { clothMap } from './fabric.mjs'
import { writeFile, unlink } from 'node:fs/promises'
import { basename } from 'node:path'
const bundle = (entry, outfile, platform, extra = {}) =>
  build({
    entryPoints: [entry],
    outfile,
    platform,
    format: 'esm',
    bundle: true,
    target: 'es2022',
    ...extra,
  })
// The shipped Node game loads the JSON at startup so a deck edit only needs a restart.
const decks = {
  name: 'deck-files',
  setup(b) {
    b.onLoad({ filter: /cards[\\/](symptoms|causes|treatments|prescriptions|christmas)\.json$/ }, (args) => ({
      contents: `import {readFileSync} from 'node:fs';
      export default JSON.parse(readFileSync(new URL('./cards/${basename(args.path)}',import.meta.url),'utf8'))`,
      loader: 'js',
    }))
  },
}
if (process.argv[2] === 'test') {
  await bundle('test/rules.ts', '.tests.mjs', 'node')
} else {
  await bundle('client/game.ts', 'static/game.js', 'browser', { minify: true, external: ['./ward.js'] })
  await bundle('bake.ts', '.bake.mjs', 'node')
  const { lighting } = await import('./.bake.mjs')
  await unlink('.bake.mjs')
  const fabric = clothMap()
  const ao = lighting((name, root, ao) => exportDoctor(name, root, ao, fabric))
  await writeFile('static/fabric.png', fabric)
  await bundle('client/ward.ts', 'static/ward.js', 'browser', {
    minify: true,
    legalComments: 'inline',
    define: { STAFF_AO: JSON.stringify(ao) },
  })
  await bundle('server/local.ts', 'play.mjs', 'node', { plugins: [decks] })
}
