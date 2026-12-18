import { doctors, roster, validDoctor } from '../shared'
import symptoms from '../cards/symptoms.json'
import causes from '../cards/causes.json'
import treatments from '../cards/treatments.json'
import christmas from '../cards/christmas.json'
import rx from '../cards/prescriptions.json'
import { cleanPrescription, prescriptionError } from './prescription'
import { catalog, effectivePacks, type PackId, type Rating } from '../packs'

export type { Rating } from '../packs'
export type Card = { id: string; rating: Rating; text: string; kind?: 'writeIn' | 'written'; limit?: number }
type BankCard = Card & { topic: string; replyTo?: string; pack: PackId }
type Bank = { symptoms: BankCard[]; causes: BankCard[]; treatments: BankCard[] }
const sources = { Default: { symptoms, causes, treatments }, Christmas: christmas }
const banks = new Map<PackId, Bank>()
export const index = new Map<string, BankCard>()
for (const { id } of catalog) {
  banks.set(id, { symptoms: [], causes: [], treatments: [] })
}
for (const [group, source] of Object.entries(sources)) {
  for (const kind of ['symptoms', 'causes', 'treatments'] as const) {
    for (const card of source[kind]) {
      const pack = catalog.find((p) => p.group === group && p.rating === card.rating)
      if (
        !pack || !/^[sct][FU]\d+$/.test(card.id) ||
        card.id[0] !== kind[0] || index.has(card.id) ||
        card.rating !== (card.id[1] === 'F' ? '10+' : '18+') ||
        !/^[a-z]+$/.test(card.topic) || !card.text.trim() || Array.from(card.text).length > 96
      ) throw Error('Invalid card ' + card.id)
      const entry = { ...card, rating: pack.rating, pack: pack.id }
      index.set(card.id, entry)
      banks.get(pack.id)![kind].push(entry)
    }
  }
}
for (const t of index.values()) {
  if (t.replyTo) {
    const c = index.get(t.replyTo)
    if (
      !t.id.startsWith('t') || !c?.id.startsWith('c') || c.pack !== t.pack || c.topic !== t.topic
    ) throw Error('Invalid reply ' + t.id)
  }
}
// Keep original topic tags on disk, including the singular ear in the new cards.
const canonical = (topic: string) => (topic === 'ear' ? 'ears' : topic)
function compatible(s: { topic: string; rating: string }, c: { topic: string; rating: string }) {
  return (
    s.rating === c.rating &&
    (c.topic === 'any' || s.topic === 'any' || canonical(c.topic) === canonical(s.topic))
  )
}
for (const [id, bank] of banks) {
  // A standalone pack must cover 37 rounds of five plays, 30 held cards and five discards.
  if (!bank.symptoms.length || bank.treatments.length < 220) throw Error('Incomplete pack ' + id)
  for (const s of bank.symptoms) {
    if (bank.causes.filter((c) => compatible(s, c)).length < 3)
      throw Error('Insufficient causes for ' + s.id + ' in ' + id)
  }
}
// Resolve on the server, including old rooms and untrusted or stale selections.
function poolFor(r: Room, kind: keyof Bank) {
  return effectivePacks(r.mode, r.packs).flatMap((id) => banks.get(id)![kind])
}
if (
  ![rx.writeInPercent, rx.swapMatchPercent, rx.maxCharacters, rx.cooldownRounds].every(
    (n) => Number.isInteger(n) && n >= 0,
  ) ||
  rx.writeInPercent + rx.swapMatchPercent > 100 ||
  rx.maxCharacters < 1 ||
  rx.maxCharacters > 90
)
  throw Error('Invalid prescription rules')
for (const rating of ['10+', '18+']) {
  if (rx.templates.filter((t) => t.rating === rating && t.kind === 'writeIn' && t.text.trim()).length !== 1)
    throw Error('Missing prescription template for ' + rating)
}
type Player = {
  seat: number
  name: string
  avatar: number
  score: number
  bot: boolean
  key: string
  hand: string[]
  discarded?: string
  nextWriteInRound?: number
  seen: number
}
type Submission = { seat: number; id: string; revealed: boolean; prescription?: string }
type Phase = 'lobby' | 'flip' | 'draw' | 'choose' | 'submit' | 'read' | 'award' | 'result' | 'over'
export type Move = {
  n: number
  seat: number
  type: 'draw' | 'play' | 'flip' | 'win'
  source: 'case' | 'rx' | 'center'
}
type Case = { round: number; winner: string; avatar: number; cards: string[]; prescription?: string }
export type Room = {
  code: string
  revision: number
  mode: Rating
  packs?: PackId[]
  target: number
  phase: Phase
  round: number
  players: Player[]
  host: number
  judge: number
  spectators: { key: string; seen: number }[]
  decks: Record<string, string[]>
  format: 2 | 3
  played: string[]
  cause: string
  options: string[]
  symptom: string
  plays: Submission[]
  history: Case[]
  anim: Move[]
  counter: number
  due: number
  sim: null | { key: string; view: number; auto: boolean }
}
export type Command = {
  op: string
  code?: string
  auth?: string
  name?: string
  avatar?: number
  mode?: Rating
  packs?: string[]
  target?: number
  seat?: number
  id?: string
  round?: number
  ack?: boolean
  prescription?: string
}
export class RuleError extends Error {}
export function assert(ok: unknown, msg = 'That’s not your move.'): asserts ok {
  if (!ok) throw new RuleError(msg)
}
const random = (n: number) => Math.floor(Math.random() * n)
function shuffle<T>(a: T[]) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = random(i + 1)
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}
const pick = <T>(a: T[]) => a[random(a.length)]
function newPlayer(r: Room, name: string, avatar: number, key: string, bot = false): Player {
  assert(r.players.length < 6, 'All six seats are taken. Join as a watcher.')
  let seat = 0
  while (r.players.some((p) => p.seat === seat)) seat++
  const p = { seat, name, avatar, score: 0, bot, key, hand: [] as string[], seen: Date.now() }
  r.players.push(p)
  r.players.sort((a, b) => a.seat - b.seat)
  return p
}
function addBot(r: Room) {
  const free = roster.filter((i) => r.players.every((p) => p.avatar !== i))
  // The lab showcases the new doctors together. Normal lobbies vary the roster.
  const a = r.sim ? free[0] : pick(free)
  let name: string = doctors[a].name
  let suffix = 1
  while (r.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) name = 'Bot ' + suffix++
  newPlayer(r, name, a, '', true)
}
function identity(c: Command) {
  const name = typeof c.name === 'string' ? c.name.trim().replace(/\s+/g, ' ') : ''
  assert(
    name && name.length <= 16 && !/[<>\x00-\x1F]/.test(name),
    'Enter a display name of 1 to 16 characters.',
  )
  assert(validDoctor(c.avatar!), 'Choose a doctor.')
  return { name, avatar: c.avatar! }
}
export function create(c: Command, code: string, key: string): Room {
  assert(c.mode === '10+' || c.mode === '18+', 'Choose a card rating.')
  assert([3, 5, 7].includes(c.target!), 'Pick a winning score.')
  const { name, avatar } = identity(c)
  const r: Room = {
    code,
    revision: 0,
    mode: c.mode,
    packs: effectivePacks(c.mode, c.packs),
    target: c.target!,
    phase: 'lobby',
    round: 0,
    players: [],
    host: 0,
    judge: 0,
    spectators: [],
    decks: {},
    format: 3,
    played: [],
    cause: '',
    options: [],
    symptom: '',
    plays: [],
    history: [],
    anim: [],
    counter: 0,
    due: 0,
    sim: null,
  }
  newPlayer(r, name, avatar, key)
  if (c.op === 'simulate') {
    r.sim = { key, view: 0, auto: true }
    while (r.players.length < 6) addBot(r)
    start(r)
  }
  return r
}
export function join(r: Room, c: Command, key: string) {
  assert(!r.sim, 'Simulation rooms are private.')
  assert(r.mode === '10+' || c.ack, 'ADULT')
  const { name, avatar } = identity(c)
  if (c.op === 'watch') {
    r.spectators = r.spectators.filter((s) => Date.now() - s.seen < 120000)
    assert(r.spectators.length < 80, 'Watch room full.')
    r.spectators.push({ key, seen: Date.now() })
  } else {
    assert(r.phase === 'lobby', 'Game in progress. Join as a watcher.')
    assert(
      !r.players.some((p) => p.name.toLowerCase() === name.toLowerCase()),
      'That name is already on the roster.',
    )
    newPlayer(r, name, avatar, key)
  }
}
function who(r: Room, key: string) {
  assert(key, 'SESSION')
  if (r.sim) {
    assert(key === r.sim.key, 'SESSION')
    return r.players.find((p) => p.seat === r.sim!.view)
  }
  const p = r.players.find((p) => p.key === key)
  assert(p || r.spectators.some((s) => s.key === key), 'SESSION')
  return p
}

// Independent shuffle bags prevent repeated topics and repeated options within a draw.
function take(r: Room, name: string, pool: string[], excluded: string[] = []) {
  const bag = (r.decks[name] ??= [])
  const eligible = new Set(pool.filter((id) => !excluded.includes(id)))
  let i = bag.findLastIndex((id) => eligible.has(id))
  if (i < 0) {
    assert(eligible.size, 'Add more cards to ' + name)
    const blocked = shuffle(pool.filter((id) => !eligible.has(id)))
    r.decks[name] = [...blocked, ...shuffle([...eligible])]
    return r.decks[name].pop()!
  }
  return bag.splice(i, 1)[0]
}
function drawSymptom(r: Room) {
  const pool = poolFor(r, 'symptoms')
  const topics = [...new Set(pool.map((s) => canonical(s.topic)))]
  const previous = r.history.at(-1)?.cards[0]
  const last = previous && canonical(index.get(previous)!.topic)
  const topic = take(r, 'topics', topics, last && topics.length > 1 ? [last] : [])
  return take(
    r,
    'symptoms.' + topic,
    pool.filter((s) => canonical(s.topic) === topic).map((s) => s.id),
  )
}
// Keep past winning lines out of subsequent hands while the pool permits.
function fresh(r: Room, pool: string[], column: number, needed: number) {
  const won = new Set(r.history.map((h) => h.cards[column]))
  const available = pool.filter((id) => !won.has(id))
  return available.length >= needed ? available : pool
}
function drawCauses(r: Room) {
  const symptom = index.get(r.symptom)!
  const topic = canonical(symptom.topic)
  const pool = poolFor(r, 'causes').filter((c) => compatible(symptom, c))
  const specific = pool.filter((c) => c.topic !== 'any').map((c) => c.id)
  const general = pool.filter((c) => c.topic === 'any').map((c) => c.id)
  // Share the general bag across all topics. A brand new topic can run on it alone.
  const exactCount = Math.min(specific.length, general.length ? Math.max(2, 3 - general.length) : 3)
  function deal(key: string, ids: string[], n: number) {
    const eligible = fresh(r, ids, 1, n)
    for (let i = 0; i < n; i++) r.options.push(take(r, 'causes.' + key, eligible, r.options))
  }
  deal(topic === 'any' ? 'all' : topic, specific, exactCount)
  deal('any', general, 3 - exactCount)
  shuffle(r.options)
}
const blank = (id: string) => id.startsWith('tW')

// A single roll keeps the match and write-in percentages independent of eligibility.
// A hand is never changed by a new case or by rotating the judge.
function drawTreatment(r: Room, p: Player, reason: 'deal' | 'swap' | 'refill'): string {
  const roll = reason === 'deal' ? 100 : random(100)
  if (roll < rx.writeInPercent && r.round >= (p.nextWriteInRound ?? 0) && !p.hand.some(blank)) {
    p.nextWriteInRound = r.round + rx.cooldownRounds
    // No seat or draw order in the ID. Multiple players can reveal identical text.
    return 'tW' + crypto.randomUUID()
  }
  const blocked = new Set(r.played)
  for (const player of r.players) {
    for (const id of player.hand) blocked.add(id)
    if (player.discarded) blocked.add(player.discarded)
  }
  const available = poolFor(r, 'treatments').filter((t) => !blocked.has(t.id))
  assert(available.length, 'Out of unused treatments. Add cards to this deck.')
  if (reason === 'swap') {
    const causeTopic = index.get(r.cause)!.topic
    const topic = canonical(causeTopic === 'any' ? index.get(r.symptom)!.topic : causeTopic)
    if (roll >= rx.writeInPercent && roll < rx.writeInPercent + rx.swapMatchPercent) {
      const replies = available.filter((t) => t.replyTo === r.cause)
      if (replies.length) return pick(replies).id
      const topical = available.filter((t) => topic !== 'any' && canonical(t.topic) === topic && !t.replyTo)
      if (topical.length) return pick(topical).id
    }
    // An ordinary swap must not accidentally force the scripted ending.
    const other = available.filter((t) => t.replyTo !== r.cause)
    if (other.length) return pick(other).id
  }
  return pick(available).id
}

// Existing matches keep their hands and all known played cards. Format 2 saved
// only previous winners and the current round's submissions.
export function upgrade(r: Room) {
  if (r.format === 3) return false
  r.played = []
  if (r.format === 2) {
    r.played = [...new Set([...r.history.map((h) => h.cards[2]), ...r.plays.map((t) => t.id)])]
    r.format = 3
    return true
  }
  // Pre-comic rooms used incompatible IDs. Keep seats and scores, restart the case.
  const old = r as Room & { previousCases?: Case[]; patient?: string }
  old.previousCases = r.history
  r.history = []
  delete old.patient
  r.format = 3
  r.decks = {}
  r.plays = []
  r.anim = []
  r.options = []
  r.symptom = ''
  r.cause = ''
  r.players.forEach((p) => {
    p.hand = []
  })
  if (r.phase === 'over' || r.phase === 'lobby') {
    r.phase = 'lobby'
    r.round = 0
  } else {
    r.phase = 'flip'
    for (const p of r.players) for (let i = 0; i < 5; i++) p.hand.push(drawTreatment(r, p, 'deal'))
  }
  return true
}
function motion(r: Room, seat: number, type: Move['type'], source: Move['source']) {
  r.anim.push({ n: ++r.counter, seat, type, source })
  r.anim = r.anim.slice(-18)
}
function next(r: Room) {
  if (r.round)
    r.judge = r.players[(r.players.findIndex((p) => p.seat === r.judge) + 1) % r.players.length].seat
  for (const p of r.players) delete p.discarded
  r.round++
  r.plays = []
  r.options = []
  r.cause = ''
  r.symptom = ''
  r.phase = 'flip'
}
function start(r: Room) {
  assert(r.players.length >= 3, 'At least three doctors are required.')
  r.history = []
  r.round = 0
  r.played = []
  r.judge = r.host
  r.anim = []
  r.decks = {}
  r.players.forEach((p) => {
    p.hand = []
    p.score = 0
    delete p.nextWriteInRound
    delete p.discarded
  })
  for (const p of r.players) {
    for (let i = 0; i < 5; i++) p.hand.push(drawTreatment(r, p, 'deal'))
    motion(r, p.seat, 'draw', 'rx')
  }
  next(r)
  r.due = Date.now() + 1600
}
function pending(r: Room, p: Player) {
  if (r.phase === 'submit') return p.seat !== r.judge && !r.plays.some((t) => t.seat === p.seat)
  return p.seat === r.judge && !['lobby', 'over'].includes(r.phase)
}
function play(r: Room, p: Player, c: Command) {
  const { seat } = p,
    { op, id } = c
  assert(c.round === r.round && pending(r, p))
  const writing = r.phase === 'submit' && op === 'submit' && typeof id === 'string' && blank(id)
  assert(writing || c.prescription === undefined, 'Only a write-in treatment accepts text.')
  switch (r.phase) {
    case 'flip':
      assert(op === 'flip')
      r.symptom = drawSymptom(r)
      r.phase = 'draw'
      motion(r, seat, 'flip', 'case')
      break
    case 'draw':
      assert(op === 'draw')
      drawCauses(r)
      r.phase = 'choose'
      motion(r, seat, 'draw', 'case')
      break
    case 'choose':
      assert(op === 'choose' && id && r.options.includes(id))
      r.cause = id
      r.options = []
      r.phase = 'submit'
      motion(r, seat, 'play', 'case')
      break
    case 'submit': {
      assert(id && p.hand.includes(id))
      const slot = p.hand.indexOf(id)
      if (op === 'swap') {
        assert(!p.discarded, 'You’ve already swapped a card this round.')
        p.hand[slot] = drawTreatment(r, p, 'swap')
        p.discarded = id
        motion(r, seat, 'draw', 'rx')
        return
      }
      assert(op === 'submit')
      let prescription: string | undefined
      if (writing) {
        assert(typeof c.prescription === 'string', 'Write a prescription first.')
        prescription = cleanPrescription(c.prescription)
        const error = prescriptionError(prescription, rx.maxCharacters, r.mode === '10+')
        assert(!error, error)
      }
      // The old card is still in the hand while drawing, including any blank.
      const replacement = drawTreatment(r, p, 'refill')
      if (writing) p.nextWriteInRound = r.round + rx.cooldownRounds + 1
      else r.played.push(id)
      r.plays.push({ id, seat, revealed: false, prescription })
      p.hand[slot] = replacement
      motion(r, seat, 'play', 'rx')
      motion(r, seat, 'draw', 'rx')
      if (r.plays.length === r.players.length - 1) {
        shuffle(r.plays)
        r.phase = 'read'
      }
      break
    }
    case 'read': {
      assert(op === 'reveal')
      const card = r.plays.find((t) => !t.revealed)!
      card.revealed = true
      motion(r, seat, 'flip', 'center')
      if (r.plays.every((t) => t.revealed)) r.phase = 'award'
      break
    }
    case 'award': {
      const win = r.plays.find((t) => t.id === id)
      assert(op === 'award' && win)
      const winner = r.players.find((p) => p.seat === win.seat)!
      winner.score++
      r.history.push({
        round: r.round,
        winner: winner.name,
        avatar: winner.avatar,
        cards: [r.symptom, r.cause, win.id],
        prescription: win.prescription,
      })
      motion(r, win.seat, 'win', 'center')
      r.phase = winner.score >= r.target ? 'over' : 'result'
      break
    }
    case 'result':
      assert(op === 'next')
      next(r)
      break
    default:
      assert(false)
  }
  r.due = Date.now() + ({ submit: 720, read: 1850, award: 2800, result: 3400 }[r.phase as string] || 1400)
}
export function botStep(r: Room, force = false) {
  if (!force && Date.now() < r.due) return false
  const p = r.players.find(
    (p) => pending(r, p) && (force || (r.sim ? r.sim.auto && r.sim.view !== p.seat : p.bot)),
  )
  if (!p) return false
  const op = ({ read: 'reveal', result: 'next' } as Record<string, string>)[r.phase] || r.phase
  const id =
    op === 'submit'
      ? pick(p.hand.filter((id) => !blank(id)))
      : op === 'choose'
        ? pick(r.options)
        : op === 'award'
          ? pick(r.plays).id
          : undefined
  play(r, p, { op, id, round: r.round })
  return true
}
export function act(r: Room, key: string, c: Command): boolean {
  const p = who(r, key)
  const s = r.spectators.find((s) => s.key === key)
  const now = Date.now()
  if (c.op === 'leave') {
    if (r.sim) {
      r.players = []
      return true
    }
    if (s) r.spectators = r.spectators.filter((w) => w !== s)
    if (p) release(r, p)
    return true
  }
  if (c.op === 'poll') {
    const visitor = s || p
    let changed = false
    if (visitor && now - visitor.seen > 20000) {
      visitor.seen = now
      changed = true
    }
    return botStep(r) || changed
  }
  if (r.sim) {
    switch (c.op) {
      case 'view':
        assert(c.seat === -1 || r.players.some((p) => p.seat === c.seat))
        r.sim.view = c.seat!
        r.due = now + 1200
        return true
      case 'auto':
        r.sim.auto = !r.sim.auto
        return true
      case 'step':
        assert(botStep(r, true), 'No move to simulate.')
        return true
    }
  }
  assert(p)
  if (c.op === 'takeover') {
    assert(!r.sim && now - r.players.find((p) => p.seat === r.host)!.seen > 90000)
    r.host = p.seat
    return true
  }
  if (c.op === 'replace') {
    const lost = r.players.find((p) => p.seat === c.seat)
    assert(
      !r.sim && p.seat === r.host && lost && lost.seat !== p.seat && (lost.bot || now - lost.seen > 90000),
    )
    release(r, lost)
    return true
  }
  if (c.op === 'target') {
    assert(p.seat === r.host && r.phase === 'lobby' && [3, 5, 7].includes(c.target!))
    r.target = c.target!
    return true
  }
  if (c.op === 'start' || c.op === 'bot' || c.op === 'rematch') {
    assert(r.sim || p.seat === r.host, 'Only the host can do that.')
    assert(c.op === 'rematch' ? r.phase === 'over' : r.phase === 'lobby')
    if (c.op === 'bot') addBot(r)
    else start(r)
  } else play(r, p, c)
  p.seen = now
  return true
}
function release(r: Room, p: Player) {
  if (r.phase === 'lobby') r.players = r.players.filter((t) => t !== p)
  else {
    p.bot = true
    p.key = ''
  }
  if (r.host === p.seat) r.host = r.players.find((q) => !q.bot)?.seat ?? -1
}
function card(id: string): Card {
  const src = index.get(id)!
  return { id: src.id, rating: src.rating, text: src.text }
}
function treatment(r: Room, id: string, prescription?: string): Card {
  if (!blank(id)) return card(id)
  if (prescription) return { id, rating: r.mode, kind: 'written', text: prescription }
  const packs = effectivePacks(r.mode, r.packs)
  const rating = catalog.some((p) => packs.includes(p.id) && p.rating === '18+') ? '18+' : '10+'
  const template = rx.templates.find((t) => t.rating === rating)!
  return { id, rating, kind: 'writeIn', text: template.text, limit: rx.maxCharacters }
}
export function view(r: Room, key: string) {
  const p = who(r, key)
  const me = p?.seat ?? -1
  return {
    code: r.code,
    rev: r.revision,
    rxRules: {
      writeInPercent: rx.writeInPercent,
      swapMatchPercent: rx.swapMatchPercent,
      cooldownRounds: rx.cooldownRounds,
      maxCharacters: rx.maxCharacters,
    },
    phase: r.phase,
    round: r.round,
    mode: r.mode,
    packs: effectivePacks(r.mode, r.packs),
    target: r.target,
    host: r.host,
    judge: r.judge,
    me,
    players: r.players.map((q) => ({
      seat: q.seat,
      name: q.name,
      score: q.score,
      avatar: q.avatar,
      bot: r.sim ? false : q.bot,
      submitted: r.plays.some((t) => t.seat === q.seat),
      away: !r.sim && !q.bot && Date.now() - q.seen > 90000,
    })),
    watchers: r.spectators.filter((s) => Date.now() - s.seen < 90000).length,
    symptom: r.symptom ? card(r.symptom) : null,
    cause: r.cause ? card(r.cause) : null,
    submissions: r.plays.length,
    revealed: r.plays.filter((t) => t.revealed).map((t) => treatment(r, t.id, t.prescription)),
    history: r.history.map(({ round, winner, avatar, cards, prescription }) => ({
      round,
      winner,
      avatar,
      cards: [card(cards[0]), card(cards[1]), treatment(r, cards[2], prescription)],
    })),
    ...(p
      ? {
          hand: p.hand.map((id) => treatment(r, id)),
          canSwap: r.phase === 'submit' && pending(r, p) && !p.discarded,
          ...(p.seat === r.judge ? { options: r.options.map(card) } : {}),
        }
      : {}),
    sim: r.sim ? { auto: r.sim.auto } : null,
    anim: r.anim,
  }
}
export type Snapshot = ReturnType<typeof view>
