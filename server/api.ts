import { upgrade, create, join, view, act, RuleError, assert, type Command, type Room } from './rules'
export interface Store {
  load: (code: string) => Promise<Room | null>
  save: (room: Room, previous: number) => Promise<boolean>
  clean: () => Promise<void>
}
function makeCode() {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
  return Array.from(crypto.getRandomValues(new Uint8Array(4)), (n) => letters[n % letters.length]).join(
    '',
  )
}
// All mutations use compare-and-swap. On a collision replay against the latest private room.
export async function request(db: Store, cmd: Command) {
  assert(cmd && typeof cmd.op === 'string', 'No command')
  const fresh = ['create', 'simulate'].includes(cmd.op)
  const entering = cmd.op === 'join' || cmd.op === 'watch'
  const key = fresh || entering ? crypto.randomUUID() : cmd.auth
  assert(typeof key === 'string' && key.length === 36, 'SESSION')
  if (fresh) await db.clean()
  for (let i = 0; i < 12; i++) {
    const code = fresh ? makeCode() : String(cmd.code).toUpperCase()
    assert(/^[A-Z]{4}$/.test(code), 'Enter four letters.')
    const r = fresh ? create(cmd, code, key) : await db.load(code)
    assert(r && r.players.length, 'Room not found. Check the code.')
    const old = r.revision
    const changed = upgrade(r)
    if (entering) join(r, cmd, key)
    const write = fresh || entering || act(r, key, cmd)
    if (write || changed) {
      r.revision++
      if (!(await db.save(r, old))) continue
    }
    if (cmd.op === 'leave') return { left: true }
    return { state: view(r, key), ...(fresh || entering ? { auth: key } : {}) }
  }
  throw new RuleError('The room is busy. Try again.')
}
export async function handle(db: Store, req: Request) {
  const reply = (data: unknown, status = 200) =>
    Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } })
  try {
    assert(
      req.method === 'POST' && req.headers.get('content-type')?.startsWith('application/json'),
      'Send JSON.',
    )
    const body = await req.text()
    assert(body.length < 2048, 'Request too long.')
    return reply(await request(db, JSON.parse(body)))
  } catch (e) {
    if (e instanceof RuleError || e instanceof SyntaxError)
      return reply({ error: e instanceof SyntaxError ? 'Invalid input.' : e.message }, 400)
    console.error('Room storage failed', e instanceof Error ? e.message : 'unknown')
    return reply({ error: 'The ward is offline. Please retry.' }, 503)
  }
}
