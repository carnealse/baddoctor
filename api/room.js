import { neon } from '@neondatabase/serverless'
import { handle } from '../room-engine.mjs'

let ready
function database() {
  const sql = neon(process.env.DATABASE_URL)
  return {
    async init() {
      ready ??= sql.query('CREATE TABLE IF NOT EXISTS badlobby_rooms (code text PRIMARY KEY, rev integer NOT NULL, state jsonb NOT NULL, valid_until timestamptz NOT NULL)')
        .catch(error => { ready = undefined; throw error })
      await ready
    },
    async clean() {
      await sql.query('DELETE FROM badlobby_rooms WHERE valid_until <= now()')
    },
    async load(code) {
      const rows = await sql.query('SELECT state FROM badlobby_rooms WHERE code = $1 AND valid_until > now()', [code])
      return rows[0]?.state ?? null
    },
    // Only the writer holding the current revision can change a room.
    async save(room, previous) {
      const values = [room.code, room.revision, JSON.stringify(room)]
      const rows = previous === 0
        ? await sql.query("INSERT INTO badlobby_rooms VALUES ($1, $2, $3::jsonb, now()+interval '6 hours') ON CONFLICT DO NOTHING RETURNING rev", values)
        : await sql.query("UPDATE badlobby_rooms SET rev=$2, state=$3::jsonb, valid_until=now()+interval '6 hours' WHERE code=$1 AND rev=$4 AND valid_until>now() RETURNING rev", [...values, previous])
      return rows.length === 1
    }
  }
}

export default async function room(req, res) {
  res.setHeader('Cache-Control', 'private, no-store')
  res.setHeader('Content-Type', 'application/json')
  const fail = (status, error) => { res.statusCode = status; res.end(JSON.stringify({error})) }
  if (req.method !== 'POST') return fail(405, 'POST required.')
  if (!req.headers['content-type']?.startsWith('application/json')) return fail(415, 'Send JSON.')
  if (req.headers['sec-fetch-site'] === 'cross-site') return fail(403, 'Open Bad Lobby to play.')
  if (!process.env.DATABASE_URL) return fail(503, 'Rooms are available on www.badlobby.com.')
  try {
    const body = typeof req.body === 'string' ? req.body : JSON.stringify(req.body)
    if (!body || body.length >= 2048) return fail(400, 'Invalid request size.')
    const db = database()
    await db.init()
    const result = await handle(db, new Request('https://www.badlobby.com/api/room', {
      method: 'POST', headers: {'Content-Type':'application/json'}, body
    }))
    res.statusCode = result.status
    res.end(await result.text())
  } catch (error) {
    console.error('Room unavailable', error?.code || error?.name)
    return fail(503, 'The ward is offline. Please retry.')
  }
}
