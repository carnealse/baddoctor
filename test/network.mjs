// Smoke test against the same dependency-free server players launch.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { spawn } from 'node:child_process'
import { randomInt } from 'node:crypto'

for (const mode of ['10+', '18+']) {
  test(
    mode + ' packaged HTTP server, spectator, SSE and six separate players',
    { timeout: 20000 },
    async (t) => runRoom(t, mode),
  )
}

async function runRoom(t, mode) {
  const port = randomInt(30000, 50000),
    origin = 'http://127.0.0.1:' + port
  const proc = spawn(process.execPath, ['play.mjs'], {
    env: { ...process.env, PORT: String(port), HOST: '127.0.0.1' },
  })
  t.after(() => proc.kill())
  await Promise.race([
    once(proc.stdout, 'data'),
    once(proc, 'exit').then(() => {
      throw Error('Server did not start')
    }),
  ])
  for (const path of [
    '/',
    '/game.css',
    '/game.js',
    '/ward.js',
    '/ward.png',
    '/faces.webp',
    '/night.webp',
    '/fabric.png',
    '/trauma.webp',
    '/leather.webp',
    '/panels.webp',
  ]) {
    const res = await fetch(origin + path)
    assert.equal(res.status, 200, path)
    assert.ok((await res.arrayBuffer()).byteLength > 100)
  }
  for (const url of [
    '/cards/symptoms.json',
    '/cards/causes.json',
    '/cards/treatments.json',
    '/cards/prescriptions.json',
    '/cards/christmas.json',
    '/server/rules.ts',
    '/play.mjs',
  ]) {
    assert.equal((await fetch(origin + url)).status, 404)
  }
  async function post(command) {
    const res = await fetch(origin + '/api/room', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(command),
    })
    return res.json()
  }
  const create = { op: 'create', name: 'Alex', avatar: 0, mode, ack: true, target: 3 }
  const host = await post(create)
  const defaultPack = mode === '10+' ? 'default-10' : 'default-18'
  assert.deepEqual(host.state.packs, [defaultPack])
  assert.deepEqual((await post({ ...create, packs: [] })).state.packs, [defaultPack])
  const sim = await post({
    ...create, op: 'simulate',
    packs: mode === '10+' ? ['default-18', 'christmas-18', 'christmas-10'] : ['christmas-10'],
  })
  assert.deepEqual(sim.state.packs, ['christmas-10'])
  assert.ok(sim.state.hand.every(c => c.rating === '10+' && /^tF1\d{4}$/.test(c.id)))
  assert.ok((await post({ ...create, op: 'simulate', packs: ['default-18', 'christmas-18'] }))
    .state.hand.every(c => c.rating === mode))
  const code = host.state.code
  const sse = await fetch(origin + '/api/feed?code=' + code)
  const reader = sse.body.getReader()
  t.after(() => reader.cancel())
  await reader.read()
  const seats = [
    host,
    ...(await Promise.all(
      [6, 7, 8, 9, 10].map((avatar) =>
        post({ op: 'join', ack: true, code, name: 'player' + (avatar - 5), avatar }),
      ),
    )),
  ]
  const hint = new TextDecoder().decode((await reader.read()).value)
  assert.match(hint, /^(data: [0-9]+\n\n)+$/)
  const watch = await post({ op: 'watch', ack: true, code, name: 'Observer', avatar: 1 })
  assert.equal(watch.state.players.length, 6)
  assert.deepEqual(
    watch.state.players.map((p) => p.avatar),
    [0, 6, 7, 8, 9, 10],
  )
  const act = (who, op, id, prescription) => post({ code, auth: who.auth, round: 1, op, id, prescription })
  assert.ok((await act(watch, 'view')).error)
  await act(host, 'start')
  await act(host, 'flip')
  const choices = (await act(host, 'draw')).state.options
  assert.equal(choices.length, 3)
  assert.ok(choices.every((card) => card.rating === mode))
  const anonymous = (await act(watch, 'poll')).state
  assert.equal(anonymous.symptom.rating, mode)
  assert.ok(!('hand' in anonymous) && !('options' in anonymous))
  const initial = await Promise.all(seats.map(async (s) => (await act(s, 'poll')).state.hand))
  await act(host, 'choose', choices[0].id)
  const hands = await Promise.all(seats.map(async (s) => (await act(s, 'poll')).state.hand))
  assert.deepEqual(hands, initial)
  assert.ok(hands.flat().every((card) => card.rating === mode))
  assert.equal(new Set(hands.flat().map((c) => c.id)).size, 30)
  const old = hands[1][0].id
  const swapped = (await act(seats[1], 'swap', old)).state
  assert.equal(swapped.submissions, 0)
  assert.equal(swapped.canSwap, false)
  assert.notEqual(swapped.hand[0].id, old)
  assert.deepEqual(swapped.hand.slice(1), hands[1].slice(1))
  assert.ok((await act(seats[1], 'swap', swapped.hand[1].id)).error)
  assert.deepEqual((await act(seats[1], 'poll')).state.hand, swapped.hand)
  assert.ok(!JSON.stringify((await act(watch, 'poll')).state).includes(old))
  hands[1] = swapped.hand
  const line = 'Next time, bring a spare.'
  const submitted = await Promise.all(
    seats.slice(1).map((s, i) => {
      const c = hands[i + 1][0]
      return act(s, 'submit', c.id, c.kind === 'writeIn' ? line : undefined)
    }),
  )
  assert.ok(submitted.every((r) => r.state?.hand.length === 5))
  const before = (await act(watch, 'poll')).state
  assert.equal(before.phase, 'read')
  assert.ok(!JSON.stringify(before).includes(line))
  assert.ok(!hands.flat().some((c) => JSON.stringify(before).includes(c.id)))
  for (let i = 0; i < 5; i++) await act(host, 'reveal')
  await act(host, 'award', hands[1][0].id)
  const result = (await act(watch, 'poll')).state
  assert.ok(result.history[0].cards.every((card) => card.rating === mode))
  assert.equal(result.history[0].winner, 'player1')
  assert.equal(result.players[1].score, 1)
  await act(host, 'next')
  assert.equal((await act(watch, 'poll')).state.judge, 1)
  for (const [i, player] of seats.slice(1).entries())
    assert.deepEqual((await act(player, 'poll')).state.hand, submitted[i].state.hand)
}
