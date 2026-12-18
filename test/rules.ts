import test from 'node:test'
import assert from 'node:assert/strict'
import { act, create, view, join, botStep, upgrade, index, type Room, type Command } from '../server/rules'
import { request, type Store } from '../server/api'
import { catalog, effectivePacks, selectedPacks, type PackId } from '../packs'
const user = (i: number): Command => ({ op: 'join', name: 'Doc ' + i, avatar: i % 6, ack: true })
function setup(mode: '18+' | '10+' = '10+', n = 6, packs?: string[]) {
  const r = create({ ...user(0), op: 'create', mode, target: 3, packs }, 'TEST', 'key0')
  for (let i = 1; i < n; i++) join(r, user(i), 'key' + i)
  join(r, { ...user(9), op: 'watch' }, 'watch')
  return r
}
test('Distinct card banks and IDs', () => {
  assert.equal(new Set([...index.values()].map((c) => c.text)).size, index.size)
  for (const rating of ['18+', '10+'])
    for (const prefix of ['s', 'c', 't'])
      assert.ok([...index.values()].filter((c) => c.rating === rating && c.id[0] === prefix).length >= 70)
})
test('Seat cap, consent, takeover, no live debug, restart', () => {
  const r = setup('18+')
  assert.throws(() => join(r, { ...user(9), op: 'watch', ack: false }, 'x'), /ADULT/)
  assert.throws(() => join(r, user(6), 'k'))
  assert.throws(() => act(r, 'watch', { op: 'view', seat: 2 }))
  assert.throws(() => act(r, 'key1', { op: 'step' }))
  assert.throws(() => act(r, 'key1', { op: 'start' }))
  assert.throws(() => act(r, 'key0', { op: 'replace', seat: 1 }))
  act(r, 'key0', { op: 'target', target: 7 })
  assert.equal(r.target, 7)
  r.players[0].seen = 0
  act(r, 'key2', { op: 'takeover' })
  assert.equal(r.host, 2)
  act(r, 'key2', { op: 'replace', seat: 0 })
  assert.throws(() => view(r, 'key0'))
  act(r, 'key2', { op: 'bot' })
  act(r, 'key2', { op: 'start' })
  assert.throws(() => act(r, 'key2', { op: 'target', target: 5 }))
  act(r, 'key2', { op: 'leave' })
  assert.equal(r.host, 1)
  assert.equal(r.players[2].bot, true)
})
for (const mode of ['10+', '18+'] as const)
  test(mode + ' full rounds, sorting, anonymity, roles, private hands and rematch', () => {
    const r = setup(mode)
    const turn = (i: number, op: string, id?: string) => act(r, 'key' + i, { op, id, round: r.round })
    turn(0, 'start')
    assert.equal(new Set(r.players.flatMap((p) => p.hand)).size, 30)
    const topics = new Set<string>()
    const used = new Set<string>()
    for (let n = 0; n < 13; n++) {
      const j = n % 6
      assert.equal(r.judge, j)
      assert.equal(r.round, n + 1)
      assert.throws(() => turn((j + 1) % 6, 'flip'))
      turn(j, 'flip')
      const topic = index.get(r.symptom)!.topic
      if (n < 10) {
        assert.ok(!topics.has(topic))
        topics.add(topic)
      }
      assert.equal(view(r, 'watch').symptom?.id, r.symptom)
      assert.equal(view(r, 'watch').cause, null)
      turn(j, 'draw')
      const options = view(r, 'key' + j).options!
      assert.equal(options.length, 3)
      assert.equal(new Set(options.map((c) => c.id)).size, 3)
      assert.ok(
        options.every(
          (c) =>
            c.id.startsWith('c') &&
            c.rating === mode &&
            ['any', topic === 'ear' ? 'ears' : topic].includes(index.get(c.id)!.topic),
        ),
      )
      const hands = r.players.map((p) => [...p.hand])
      const watch = view(r, 'watch')
      for (const forbidden of ['decks', 'options', 'hand', 'key', 'plays']) assert.ok(!(forbidden in watch))
      assert.ok(!JSON.stringify(watch).includes('key0'))
      assert.ok(!view(r, 'key' + ((j + 1) % 6)).options)
      assert.throws(() => turn(j, 'choose', 'no'))
      turn(j, 'choose', options[1].id)
      assert.equal(r.options.length, 0)
      assert.equal(view(r, 'watch').cause?.id, options[1].id)
      assert.equal(new Set(r.players.flatMap((p) => p.hand)).size, 30)
      assert.deepEqual(
        r.players.map((p) => p.hand),
        hands,
      )
      assert.throws(() => turn(j, 'submit', r.players[j].hand[0]))
      let win = ''
      for (const p of r.players) {
        const v = view(r, p.key)
        assert.deepEqual(
          v.hand!.map((c) => c.id),
          p.hand,
        )
        assert.ok(v.hand!.every((c) => c.rating === mode))
        if (p.seat === j) continue
        const id = p.hand.find((id) => index.has(id))!
        if (p.seat === (j + 1) % 6) win = id
        assert.ok(!used.has(id))
        used.add(id)
        assert.throws(() => turn(p.seat, 'submit', r.players[j].hand[0]))
        turn(p.seat, 'submit', id)
        assert.equal(p.hand.length, 5)
        assert.ok(!p.hand.includes(id))
        assert.equal(new Set(r.players.flatMap((p) => p.hand)).size, 30)
        assert.throws(() => turn(p.seat, 'submit', p.hand[0]))
        const { history, ...live } = view(r, 'watch')
        assert.ok(
          history.every((h) => h.cards[2].id !== id),
          'A past winning punchline was reused',
        )
        assert.ok(!JSON.stringify(live).includes('"' + id + '"'), 'Hidden submission visible to spectators')
      }
      assert.throws(() => turn(j, 'award', win))
      for (let i = 1; i < 6; i++) {
        turn(j, 'reveal')
        const revealed = view(r, 'watch').revealed
        assert.equal(revealed.length, i)
        assert.ok(revealed.every((c) => !('seat' in c) && c.rating === mode))
      }
      turn(j, 'award', win)
      assert.deepEqual(
        view(r, 'watch')
          .history.at(-1)!
          .cards.map((c) => c.id),
        [r.symptom, r.cause, win],
      )
      const kept = r.players.map((p) => [...p.hand])
      if (n < 12) turn(j, 'next')
      assert.deepEqual(
        r.players.map((p) => p.hand),
        kept,
      )
      assert.ok(kept.flat().every((id) => !used.has(id)))
    }
    assert.equal(r.phase, 'over')
    assert.equal(r.history.length, 13)
    turn(0, 'rematch')
    assert.equal(r.history.length, 0)
    assert.equal(r.round, 1)
  })
for (const mode of ['10+', '18+'] as const)
  test(mode + ' Rx swaps stay private, replace one slot and reset per player each round', () => {
    const r = setup(mode)
    const move = (seat: number, op: string, id?: string, round = r.round) =>
      act(r, 'key' + seat, { op, id, round })
    move(0, 'start')
    assert.throws(() => move(1, 'swap', r.players[1].hand[2]))
    assert.throws(() => move(0, 'swap', r.players[0].hand[0]))
    for (let round = 1; round <= 3; round++) {
      const j = r.judge
      move(j, 'flip')
      move(j, 'draw')
      move(j, 'choose', r.options[0])
      const active = r.players.filter((p) => p.seat !== j)
      const discarded = new Set<string>()
      const old = r.players.flatMap((p) => p.hand)
      assert.equal(view(r, 'key' + j).canSwap, false)
      assert.throws(() => move(j, 'swap', r.players[j].hand[2]))
      assert.throws(() => act(r, 'watch', { op: 'swap', id: active[0].hand[2], round }))
      for (const [i, p] of active.entries()) {
        const before = [...p.hand]
        const slot = round === 1 ? i : round === 2 ? 0 : 4
        const id = before[slot]
        assert.equal(view(r, p.key).canSwap, true)
        assert.throws(() => move(p.seat, 'swap', id, round - 1))
        assert.throws(() => move(p.seat, 'swap', r.players[j].hand[0]))
        move(p.seat, 'swap', id)
        discarded.add(id)
        const fresh = p.hand[slot]
        assert.ok(!old.includes(fresh))
        assert.equal(view(r, p.key).hand![slot].rating, mode)
        before[slot] = fresh
        assert.deepEqual(p.hand, before)
        assert.equal(view(r, p.key).canSwap, false)
        assert.equal(r.phase, 'submit')
        assert.equal(r.plays.length, 0)
        assert.equal(r.anim.at(-1)!.type, 'draw')
        assert.equal(r.anim.at(-1)!.source, 'rx')
        assert.throws(() => move(p.seat, 'swap', fresh), /already swapped/)
        assert.throws(() => move(p.seat, 'submit', id))
        const spectator = view(r, 'watch')
        assert.ok(!('canSwap' in spectator))
        for (const state of [spectator, view(r, 'key' + j)]) {
          assert.ok(!JSON.stringify(state).includes('"' + fresh + '"'))
          assert.ok(!JSON.stringify(state).includes('"' + id + '"'))
        }
      }
      for (const p of active)
        move(
          p.seat,
          'submit',
          p.hand.find((id) => index.has(id)),
        )
      const cards = [...r.players.flatMap((p) => p.hand), ...r.plays.map((t) => t.id)]
      assert.equal(new Set(cards).size, 35)
      assert.ok(!cards.some((id) => discarded.has(id)))
      for (const _ of active) move(j, 'reveal')
      move(j, 'award', r.plays.find((t) => t.seat === 5)!.id)
      if (round < 3) move(j, 'next')
    }
    move(0, 'rematch')
    assert.ok(r.players.every((p) => !p.discarded))
  })

test('Submitting ends the swap window even if the player never swapped', () => {
  const r = setup()
  act(r, 'key0', { op: 'start' })
  for (const op of ['flip', 'draw', 'choose']) act(r, 'key0', { op, round: 1, id: r.options[0] })
  const p = r.players[1]
  act(r, p.key, { op: 'submit', round: 1, id: p.hand[2] })
  assert.equal(view(r, p.key).canSwap, false)
  assert.throws(() => act(r, p.key, { op: 'swap', round: 1, id: p.hand[3] }))
  assert.equal(view(r, 'key2').canSwap, true)
})

test('Private simulator, viewpoint switch, single-step, full bot game', () => {
  const r = create({ ...user(0), op: 'simulate', mode: '10+', target: 3 }, 'DEMO', 'k')
  assert.throws(() => join(r, user(1), 'other'))
  assert.throws(() => view(r, 'other'))
  act(r, 'k', { op: 'view', seat: 1 })
  assert.deepEqual(
    view(r, 'k').hand?.map((c) => c.id),
    r.players[1].hand,
  )
  act(r, 'k', { op: 'view', seat: -1 })
  assert.ok(!('hand' in view(r, 'k')))
  act(r, 'k', { op: 'auto' })
  assert.equal(botStep(r), false)
  act(r, 'k', { op: 'step' })
  assert.equal(r.phase, 'draw')
  act(r, 'k', { op: 'auto' })
  let count = 0
  while (String(r.phase) !== 'over' && count++ < 300) {
    r.due = 0
    assert.ok(botStep(r))
  }
  assert.equal(r.phase, 'over')
})
test('Concurrent joins and submissions via CAS storage with private responses', async () => {
  const raw = new Map<string, Room>()
  const db: Store = {
    async clean() {},
    async load(k) {
      return structuredClone(raw.get(k) || null)
    },
    async save(r, v) {
      if ((raw.get(r.code)?.revision || 0) !== v) return false
      raw.set(r.code, r)
      return true
    },
  }
  const send = async (c: Command) => {
    const v = await request(db, c)
    if (!('state' in v)) throw Error()
    return v
  }
  const a = await send({ ...user(0), op: 'create', mode: '10+', target: 3 })
  const code = a.state!.code
  assert.match(code, /^[A-Z]{4}$/)
  const others = await Promise.all([1, 2, 3, 4, 5].map((i) => send({ ...user(i), code })))
  const w = await send({ ...user(8), op: 'watch', code })
  const host = (op: string, id?: string) => send({ op, code, auth: a.auth, round: 1, id })
  await host('start')
  await host('flip')
  const options = (await host('draw')).state!.options!
  await host('choose', options[0].id)
  const auth = others[0].auth
  const hand = (await send({ op: 'poll', code, auth })).state!.hand!
  const attempts = await Promise.allSettled(
    hand.slice(0, 2).map(({ id }) => send({ op: 'swap', auth, code, round: 1, id })),
  )
  assert.equal(attempts.filter((a) => a.status === 'fulfilled').length, 1)
  const after = (await send({ op: 'poll', code, auth })).state!
  assert.equal(after.hand!.filter((c, i) => c.id !== hand[i].id).length, 1)
  assert.equal(after.submissions, 0)
  assert.equal(after.canSwap, false)
  await Promise.all(
    others.map(async ({ auth }) => {
      const p = await send({ op: 'poll', code, auth })
      await send({ op: 'submit', auth, code, id: p.state!.hand![2].id, round: 1 })
    }),
  )
  const v = (await send({ op: 'poll', code, auth: w.auth })).state!
  assert.equal(v.phase, 'read')
  assert.equal(v.submissions, 5)
  assert.equal(v.revealed.length, 0)
  assert.ok(!('hand' in v))
})

test('Every topic-specific explanation has a matching punchline and works in a six-seat round', () => {
  const all = [...index.values()]
  for (const cause of all.filter((c) => c.id.startsWith('c') && c.topic !== 'any')) {
    assert.ok(cause.text.startsWith('I') || cause.text.startsWith('My'), cause.text)
    const r = setup(cause.rating, 6, [cause.pack])
    act(r, 'key0', { op: 'start' })
    const matching = all.filter(
      (c) => c.pack === cause.pack && c.topic === cause.topic && c.id.startsWith('s'),
    )
    assert.ok(matching.length)
    r.decks.topics = [cause.topic]
    r.decks['causes.' + cause.topic] = [cause.id]
    for (const op of ['flip', 'draw', 'choose']) act(r, 'key0', { op, round: 1, id: cause.id })
    const reply = all.find((t) => t.replyTo === cause.id)
    assert.ok(reply, cause.id)
    for (const p of r.players) {
      const snap = view(r, p.key)
      assert.ok(snap.hand!.every((c) => !('replyTo' in c) && !('topic' in c)))
      assert.ok(p.hand.every((id) => index.get(id)!.rating === cause.rating))
    }
  }
})
test('Requested adult dialogue is playable via a deliberate swap', (t) => {
  t.mock.method(Math, 'random', () => 0.1)
  const r = setup('18+', 3)
  act(r, 'key0', { op: 'start' })
  r.decks.topics = ['rear']
  r.decks['symptoms.rear'] = ['sU1']
  r.decks['causes.rear'] = ['cU1']
  const play = (op: string, id?: string, key = 'key0') => act(r, key, { op, id, round: 1 })
  play('flip')
  play('draw')
  play('choose', 'cU1')
  play('swap', r.players[1].hand[0], 'key1')
  for (const p of r.players.slice(1)) play('submit', p.hand.includes('tU1') ? 'tU1' : p.hand[0], p.key)
  play('reveal')
  play('reveal')
  play('award', 'tU1')
  assert.deepEqual(
    view(r, 'watch').history[0].cards.map((c) => c.text),
    ['I see you have anal bleeding.', 'I had too many fingers in me today.', 'Try a priest next time.'],
  )
})
test('Existing rooms retain players, score and judge without mixing incompatible IDs', () => {
  const r = setup()
  act(r, 'key0', { op: 'start' })
  r.players[2].score = 2
  r.judge = 4
  r.round = 6
  r.phase = 'choose'
  r.options = ['sF1']
  Reflect.deleteProperty(r, 'format')
  assert.equal(upgrade(r), true)
  assert.equal(upgrade(r), false)
  assert.equal(r.round, 6)
  assert.equal(r.judge, 4)
  assert.equal(r.players[2].score, 2)
  assert.equal(r.phase, 'flip')
  assert.equal(view(r, 'watch').cause, null)
  assert.equal(new Set(r.players.flatMap((p) => p.hand)).size, 30)
})

function move(r: Room, seat: number, op: string, id?: string, prescription?: string) {
  return act(r, 'key' + seat, { op, round: r.round, id, prescription })
}
function openCase(r: Room) {
  move(r, r.judge, 'flip')
  move(r, r.judge, 'draw')
  move(r, r.judge, 'choose', r.options[0])
}
function finish(r: Room, winner?: number) {
  for (const p of r.players)
    if (p.seat !== r.judge && !r.plays.some((q) => q.seat === p.seat))
      move(
        r,
        p.seat,
        'submit',
        p.hand.find((id) => index.has(id)),
      )
  for (const _ of r.plays) move(r, r.judge, 'reveal')
  move(r, r.judge, 'award', (r.plays.find((q) => q.seat === winner) ?? r.plays[0]).id)
}
function matchRoom() {
  const r = setup()
  r.target = 7
  move(r, 0, 'start')
  openCase(r)
  return r
}
test('Exactly 5 write-in and 20 deliberate outcomes in 100 eligible swap rolls. Refills have no match bonus', (t) => {
  const base = setup()
  move(base, 0, 'start')
  base.decks.topics = ['hair']
  move(base, 0, 'flip')
  move(base, 0, 'draw')
  move(
    base,
    0,
    'choose',
    base.options.find((id) => index.get(id)!.topic === 'hair')!,
  )
  const answer = [...index.values()].find((c) => c.replyTo === base.cause)!
  // Free the exact answer if the random opening deal put it in a hand.
  for (const p of base.players)
    if (p.hand.includes(answer.id)) {
      p.hand[p.hand.indexOf(answer.id)] = [...index.values()].find(
        (c) => c.id.startsWith('tF') && !base.players.some((q) => q.hand.includes(c.id)),
      )!.id
    }
  let roll = 0
  t.mock.method(Math, 'random', () => roll)
  for (const op of ['swap', 'submit']) {
    let blanks = 0,
      replies = 0
    for (let i = 0; i < 100; i++) {
      const r = structuredClone(base)
      roll = (i + 0.5) / 100
      move(r, 1, op, r.players[1].hand[0])
      const card = view(r, 'key1').hand![0]
      if (card.kind === 'writeIn') blanks++
      if (card.id === answer.id) replies++
    }
    assert.equal(blanks, 5)
    if (op === 'swap') assert.equal(replies, 20)
    else assert.ok(replies < 2)
  }
  for (const blocked of ['held', 'played']) {
    const r = structuredClone(base)
    if (blocked === 'held') r.players[0].hand[0] = answer.id
    else r.played.push(answer.id)
    roll = 0.1
    move(r, 1, 'swap', r.players[1].hand[0])
    const drawn = index.get(r.players[1].hand[0])!
    assert.notEqual(drawn.id, answer.id)
    assert.equal(drawn.topic, answer.topic)
    assert.ok(!drawn.replyTo)
  }
})
for (const mode of ['10+', '18+'] as const)
  test(mode + ' simultaneous independent blanks, validation, private reveal, winner and rematch', (t) => {
    t.mock.method(Math, 'random', () => 0)
    const r = setup(mode)
    move(r, 0, 'start')
    assert.ok(r.players.every((p) => p.hand.every((id) => index.has(id))))
    openCase(r)
    const entries = ['', 'Take a nap.', 'Take a nap.', 'A'.repeat(90), '<b>Stop it.</b>', '🚀'.repeat(90)]
    for (const p of r.players.slice(1)) {
      const printed = p.hand[0]
      assert.throws(() => move(r, p.seat, 'submit', printed, 'No cheating.'))
      move(r, p.seat, 'swap', printed)
      const card = view(r, p.key).hand![0]
      assert.equal(card.kind, 'writeIn')
      assert.equal(card.limit, 90)
      assert.equal(card.rating, mode)
      for (const invalid of [undefined, '', '   ', '\u200b', 'x'.repeat(91), '🚀'.repeat(91), 'x\u0000y'])
        assert.throws(() => move(r, p.seat, 'submit', card.id, invalid))
      if (mode === '10+') assert.throws(() => move(r, p.seat, 'submit', card.id, 'shit'))
      assert.equal(p.hand[0], card.id)
    }
    assert.equal(new Set(r.players.slice(1).map((p) => p.hand[0])).size, 5)
    for (const p of r.players.slice(1)) {
      move(r, p.seat, 'submit', p.hand[0], entries[p.seat])
      assert.ok(p.hand.every((id) => index.has(id)))
      assert.equal(p.nextWriteInRound, 5)
      for (const key of ['watch', 'key0', 'key2'])
        assert.ok(!JSON.stringify(view(r, key)).includes(entries[p.seat]))
    }
    for (let i = 1; i <= 5; i++) {
      move(r, 0, 'reveal')
      const revealed = view(r, 'watch').revealed
      assert.equal(revealed.length, i)
      assert.equal(revealed[i - 1].text, entries[r.plays[i - 1].seat])
      assert.ok(!('seat' in revealed[i - 1]))
    }
    r.players[2].score = 2
    move(r, 0, 'award', r.plays.find((q) => q.seat === 2)!.id)
    assert.equal(view(r, 'watch').history[0].cards[2].text, entries[2])
    assert.equal(r.players[2].score, 3)
    move(r, 0, 'rematch')
    assert.deepEqual(r.played, [])
    assert.ok(r.players.every((p) => !p.nextWriteInRound && p.hand.every((id) => index.has(id))))
  })
test('A held blank persists through judge rotation and blocks draws. Playing blocks the following three full rounds', (t) => {
  const r = matchRoom()
  t.mock.method(Math, 'random', () => 0)
  const p = r.players[4]
  move(r, 4, 'submit', p.hand[3])
  const id = p.hand[3]
  assert.equal(view(r, p.key).hand![3].kind, 'writeIn')
  finish(r, 5)
  for (let n = 2; n <= 10; n++) {
    move(r, r.judge, 'next')
    openCase(r)
    assert.equal(r.round, n)
    if (n <= 6) assert.equal(p.hand[3], id)
    if (r.judge !== 4) {
      move(r, 4, 'swap', p.hand[1])
      if (n < 6) assert.equal(p.hand.filter((c) => !index.has(c)).length, 1)
      if (n === 6) move(r, 4, 'submit', id, 'Give it a day.')
      if (n >= 6 && n <= 9) assert.ok(p.hand.every((c) => index.has(c)))
      if (n === 10) assert.equal(view(r, p.key).hand![1].kind, 'writeIn')
    }
    finish(r, (r.judge + 1) % 6)
    if (n >= 6 && n <= 9) assert.ok(p.hand.every((c) => index.has(c)))
  }
})
test('Discarding a blank never gives it straight back or bypasses the draw interval', (t) => {
  const r = matchRoom()
  t.mock.method(Math, 'random', () => 0)
  const p = r.players[5]
  move(r, 5, 'submit', p.hand[0])
  finish(r)
  for (let n = 2; n <= 4; n++) {
    move(r, r.judge, 'next')
    openCase(r)
    move(r, 5, 'swap', p.hand[0])
    assert.equal(
      p.hand.some((id) => !index.has(id)),
      n === 4,
    )
    finish(r)
    if (n < 4) assert.ok(p.hand.every((id) => index.has(id)))
  }
})
for (const pack of catalog)
  test(pack.id + ' longest six-player match never repeats any played card, including losing entries', (t) => {
    t.mock.method(Math, 'random', () => 0.6)
    const r = setup(pack.rating, 6, [pack.id])
    r.target = 7
    move(r, 0, 'start')
    const used = new Set<string>()
    for (let n = 1; n <= 37; n++) {
      openCase(r)
      for (const p of r.players) {
        if (p.seat === r.judge) continue
        move(r, p.seat, 'swap', p.hand[0])
        const id = p.hand[1]
        assert.ok(!used.has(id))
        used.add(id)
        move(r, p.seat, 'submit', id)
      }
      const hands = r.players.flatMap((p) => p.hand)
      assert.ok([r.symptom, r.cause, ...used, ...hands].every(id => index.get(id)?.pack === pack.id))
      assert.equal(new Set(hands).size, 30)
      assert.ok(hands.every((id) => !used.has(id)))
      finish(r, (r.judge + 1) % 6)
      if (n < 37) move(r, r.judge, 'next')
    }
    assert.equal(r.phase, 'over')
    assert.equal(used.size, 185)
  })
test('Prior hosted format keeps existing hands and excludes known earlier plays', () => {
  const r = matchRoom()
  finish(r, 1)
  move(r, r.judge, 'next')
  openCase(r)
  const id = r.players[3].hand[3]
  move(r, 3, 'submit', id)
  const hands = r.players.map((p) => [...p.hand])
  r.format = 2
  Reflect.deleteProperty(r, 'played')
  assert.ok(upgrade(r))
  assert.deepEqual(
    r.players.map((p) => p.hand),
    hands,
  )
  assert.ok(r.played.includes(id) && r.played.includes(r.history[0].cards[2]))
  assert.equal(r.phase, 'submit')
  assert.equal(upgrade(r), false)
})

test('The new roster is available independently of the six seats', () => {
  for (let avatar = 0; avatar < 11; avatar++) {
    const args = { ...user(0), op: 'simulate', mode: '10+' as const, target: 3, avatar }
    const r = create(args, 'TEST', 'key0')
    const state = view(r, 'key0')
    assert.equal(state.players[0].avatar, avatar)
    assert.deepEqual(
      new Set(state.players.map((p) => p.avatar)),
      new Set([avatar, 6, 7, 8, 9, 10, ...(avatar >= 6 ? [0] : [])]),
    )
  }
  for (const avatar of [-1, 11, 6.5, NaN])
    assert.throws(() => join(setup('10+', 3), { ...user(4), avatar }, 'x'), /Choose a doctor/)
})
test('Every symptom has three distinct private, age-compatible options, including general causes', () => {
  const all = [...index.values()]
  assert.equal(index.get('sU32')!.text, 'You’re so dehydrated your urine sample was powder.')
  for (const symptom of all.filter((c) => c.id[0] === 's')) {
    const r = setup(symptom.rating, 3, [symptom.pack])
    const topic = symptom.topic === 'ear' ? 'ears' : symptom.topic
    move(r, 0, 'start')
    r.decks.topics = [topic]
    r.decks['symptoms.' + topic] = [symptom.id]
    move(r, 0, 'flip')
    assert.equal(r.symptom, symptom.id)
    move(r, 0, 'draw')
    assert.equal(new Set(r.options).size, 3)
    const compatible = all.filter((c) => c.id[0] === 'c' && c.pack === symptom.pack && c.topic === topic)
    const options = r.options.map((id) => index.get(id)!)
    assert.equal(options.filter((c) => c.topic === 'any').length, 3 - Math.min(2, compatible.length))
    assert.ok(options.every((c) => c.rating === r.mode && (c.topic === topic || c.topic === 'any')))
    assert.ok(!view(r, 'key1').options)
    assert.ok(!view(r, 'watch').options)
  }
})
test('All general explanations can be chosen. A lucky swap follows the symptom topic', (t) => {
  t.mock.method(Math, 'random', () => 0.1)
  for (const c of [...index.values()].filter((q) => q.id[0] === 'c' && q.topic === 'any')) {
    const r = setup(c.rating, 3, [c.pack])
    const topic = c.pack.startsWith('christmas') ? 'hair' : c.rating === '10+' ? 'hair' : 'rear'
    move(r, 0, 'start')
    r.decks.topics = [topic]
    r.decks['causes.any'] = [c.id]
    move(r, 0, 'flip')
    move(r, 0, 'draw')
    move(r, 0, 'choose', c.id)
    move(r, 1, 'swap', r.players[1].hand[0])
    assert.equal(index.get(r.players[1].hand[0])!.topic, topic)
  }
})

test('Independent mode defaults, fallback and filtering untrusted IDs', () => {
  assert.deepEqual(selectedPacks('10+', []), [])
  assert.deepEqual(effectivePacks('10+', []), ['default-10'])
  assert.deepEqual(effectivePacks('18+', []), ['default-18'])
  for (const bad of [null, {}, undefined, 'default-10', ['no-such-pack'], ['__proto__']]) {
    assert.deepEqual(effectivePacks('18+', bad), ['default-18'])
  }
  assert.deepEqual(setup('10+', 3, ['christmas-18', 'default-18']).packs, ['default-10'])
  assert.deepEqual(setup('10+', 3, ['christmas-18', 'christmas-10', 'christmas-10']).packs, ['christmas-10'])
  assert.deepEqual(setup('18+', 3, ['default-10']).packs, ['default-10'])
  const r = setup('18+')
  delete r.packs
  assert.deepEqual(view(r, 'key0').packs, ['default-18'])
})

test('Every pack combination in both modes stays inside the server-approved selection', () => {
  for (const mode of ['10+', '18+'] as const) for (let mask = 0; mask < 1 << catalog.length; mask++) {
    const requested = catalog.filter((_, i) => mask & (1 << i)).map(p => p.id)
    const expected: PackId[] = requested.filter(id => mode === '18+' || id.endsWith('-10'))
    if (!expected.length) expected.push(mode === '18+' ? 'default-18' : 'default-10')
    const r = setup(mode, 6, requested)
    assert.deepEqual(r.packs, expected)
    if (mode === '18+') assert.throws(() => join(r, { ...user(8), op: 'watch', ack: false }, 'no'), /ADULT/)
    act(r, 'key0', { op: 'start', packs: ['default-18'] })
    const check = (id: string) => {
      if (id.startsWith('tW')) return
      const card = index.get(id)!
      assert.ok(expected.includes(card.pack), card.id)
      if (mode === '10+') assert.equal(card.rating, '10+')
    }
    while (r.phase !== 'over') {
      move(r, r.judge, 'flip')
      move(r, r.judge, 'draw')
      check(r.symptom)
      r.options.forEach(check)
      assert.ok(r.options.every(id => index.get(id)?.rating === index.get(r.symptom)?.rating))
      move(r, r.judge, 'choose', r.options[0])
      for (const p of r.players) {
        p.hand.forEach(check)
        if (p.seat !== r.judge) {
          move(r, p.seat, 'swap', p.hand[0])
          check(p.hand[0])
        }
      }
      finish(r)
      r.players.flatMap(p => p.hand).forEach(check)
      if (r.phase === 'result') move(r, r.judge, 'next')
    }
    move(r, 0, 'rematch')
    assert.deepEqual(view(r, 'watch').packs, expected)
    r.players.flatMap(p => p.hand).forEach(check)
  }
})
