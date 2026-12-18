import { icon as I, face, esc, art } from './icons'
import type { Snapshot, Rating, Command, Card } from '../server/rules'
import { doctors, roster, validDoctor } from '../shared'
import type { Turntable, Ward } from './ward'
import { cleanPrescription, prescriptionError } from '../server/prescription'
import { audioEnabled, changeAudio, changePacks, roomPacks, settingsBody } from './settings'
import { createMenuAudio } from './menu-audio'

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const root = el('bad-doctor')
const local = !!root.dataset.local
const urlCode = new URLSearchParams(location.search)
  .get('room')
  ?.slice(0, 4)
  .toUpperCase()
  .replace(/[^A-Z]/g, '')
let tab = urlCode ? 'join' : 'create',
  code = urlCode || '',
  mode: Rating = '10+',
  target = 3
const savedDoctor = Number(localStorage.getItem('bd-avatar') ?? 6)
let name = localStorage.getItem('bd-name') || '',
  avatar = validDoctor(savedDoctor) ? savedDoctor : 6
let room: Snapshot | undefined,
  token = sessionStorage.getItem('bd-auth') || '',
  liveCode = sessionStorage.getItem('bd-room') || ''
if (urlCode && liveCode !== urlCode) {
  token = ''
  liveCode = ''
}
let locked = false,
  simOpen = false,
  selected = '',
  draft = '',
  newTreatment = '',
  modal = '',
  sound = localStorage.getItem('bd-muted') !== 'yes'
let ac: AudioContext | undefined, ward: Ward | undefined, feed: EventSource | undefined
let fx: GainNode | undefined, editingMode: Rating = mode
let menuAudio: ReturnType<typeof createMenuAudio> | undefined
function updateAudio() {
  if (fx) fx.gain.value = sound && audioEnabled('fx') ? 1 : 0
  // A saved token means we're restoring a room, even while sign-in is visible.
  const home = sound && !room && !token && !document.hidden && ac?.state === 'running'
  menuAudio?.(home && audioEnabled('music'), home && audioEnabled('announcements'))
}
function initAudio() {
  if (ac || !window.AudioContext) return
  try {
    ac = new AudioContext()
  } catch {
    // Keep sign-in usable if the browser cannot open an audio device.
    return
  }
  fx = ac.createGain()
  fx.connect(ac.destination)
  menuAudio = createMenuAudio(ac)
  ac.addEventListener('statechange', updateAudio)
  updateAudio()
}
function unlockAudio() {
  initAudio()
  if (ac?.state === 'suspended') void ac.resume().catch(() => {})
}
let loadingWard = false,
  lastError = 0,
  countdown = 0,
  polling = false
let preview: Turntable | undefined,
  inspecting = avatar
const textTab = (op: string) => (op === 'create' ? 'Host' : op === 'join' ? 'Join' : 'Watch')
const button = (cmd: string, text: string, cls = '', attr = '') =>
  '<button type="button" class="' + cls + '" data-do="' + cmd + '" ' + attr + '>' + text + '</button>'
const ico = (cmd: string, ic: string, title: string) =>
  button(cmd, I(ic), 'icon', 'title="' + title + '" aria-label="' + title + '"')
const close = () => button('close', I('close'), 'close', 'aria-label="Close"')
function beep(freq = 620, duration = 0.08, delay = 0) {
  if (!sound || !ac || !fx || !audioEnabled('fx') || ac.state !== 'running') return
  const o = ac.createOscillator(),
    g = ac.createGain(),
    t = ac.currentTime + delay
  o.connect(g)
  g.connect(fx)
  o.type = 'triangle'
  o.frequency.value = freq
  g.gain.setValueAtTime(0.08, t)
  g.gain.exponentialRampToValueAtTime(0.001, t + duration)
  o.start(t)
  o.stop(t + duration)
}
function toast(s: string) {
  const t = el('notice')
  t.textContent = s
  t.hidden = false
  clearTimeout(countdown)
  countdown = window.setTimeout(() => (t.hidden = true), 3500)
}
root.innerHTML =
  '<section id="admit"></section><section id="ward" hidden><canvas id="table" aria-label="Operating theatre and six seats"></canvas><div id="seating"></div><div id="center"></div></section><section id="hud"></section><header id="top"></header><aside id="lab"></aside><dialog id="popup"></dialog><div role="status" id="notice" hidden></div>'
const popup = el<HTMLDialogElement>('popup')
const writePrompt = 'Write your prescription'
const swapPrompt = 'Discard and draw a new card?'
popup.setAttribute('aria-labelledby', 'dialog-title')
popup.addEventListener('close', () => {
  if (popup.open) return
  preview?.dispose()
  preview = undefined
  modal = ''
  popup.innerHTML = ''
})
function show(title: string, html: string, wide = false) {
  modal = title
  popup.className = wide ? 'wide' : ''
  popup.innerHTML = close() + '<h2 id="dialog-title">' + title + '</h2>' + html
  if (!popup.open) popup.showModal()
}
function settings(forMode: Rating, packsOnly = false) {
  editingMode = forMode
  show(packsOnly ? 'Load packs' : 'Menu', settingsBody(forMode, !sound, packsOnly, room?.packs))
  popup.classList.add('settings')
}
function askSwap() {
  const card = room?.hand?.find((c) => c.id === selected)
  if (!room?.canSwap || !card) return
  show(
    swapPrompt,
    `<div class="swap-card"><b>${I('pill')} Treatment</b><span>${esc(card.text)}</span></div>
    <p>This uses your one swap for the round. You can still play any card in your hand.</p>
    <div class="swap-actions">${button('close', 'Cancel', 'secondary', 'autofocus')}
      ${button('swap:' + card.id, 'Discard &amp; draw', 'primary')}</div>`,
  )
  popup.classList.add('swap-dialog')
}
function previewCard(c?: Card): Card | undefined {
  return c?.kind === 'writeIn' && draft ? { ...c, kind: 'written', text: draft } : c
}
function writePrescription() {
  const r = room
  const c = r?.hand?.find((t) => t.id === selected)
  if (
    !r ||
    !c ||
    c.kind !== 'writeIn' ||
    !c.limit ||
    r.phase !== 'submit' ||
    r.me === r.judge ||
    r.players.find((p) => p.seat === r.me)?.submitted
  )
    return
  const limit = c.limit
  show(
    writePrompt,
    `
    <div class="chart-lines">
      <p><strong>Doctor</strong> ${esc(r.symptom!.text)}</p>
      <p><strong>Patient</strong> ${esc(r.cause!.text)}</p>
    </div>
    <div class="rx-pad">
      <label for="rx-line">℞ &nbsp; Treatment</label>
      <textarea id="rx-line" rows="4" autofocus spellcheck="true" aria-describedby="rx-tip rx-count" placeholder="Give your worst advice…"></textarea>
      <div><small id="rx-tip">${r.mode === '10+' ? 'Keep it family friendly.' : 'Only you can see this draft.'}</small><output id="rx-count" for="rx-line"></output></div>
    </div>
    <div class="swap-actions">${button('close', 'Cancel', 'secondary')}${button('previewRx', 'Preview', 'primary', 'id="rx-preview" disabled')}</div>`,
  )
  popup.classList.add('rx-dialog')
  const input = el<HTMLTextAreaElement>('rx-line')
  const preview = el<HTMLButtonElement>('rx-preview')
  const tip = el('rx-tip'),
    hint = tip.textContent
  const update = () => {
    // Count code points rather than splitting an emoji at the UTF-16 boundary.
    const chars = Array.from(input.value.normalize('NFC'))
    if (chars.length > limit) input.value = chars.slice(0, limit).join('')
    el('rx-count').textContent = Math.min(limit, chars.length) + ' / ' + limit
    const text = cleanPrescription(input.value)
    const error = prescriptionError(text, limit, r.mode === '10+')
    tip.textContent = text && error ? error : hint
    preview.disabled = !!error
  }
  input.oninput = update
  input.value = draft
  update()
  input.focus()
  input.setSelectionRange(input.value.length, input.value.length)
}

// Use as much of each printed area as possible. The art yields first, then
// reduce type only if the rendered line breaks still overflow that screen.
function fitWrittenCards() {
  for (const line of root.querySelectorAll<HTMLElement>('.zoom .panel:not(.empty) span,.hand button span')) {
    const box = line.parentElement!
    if (!box.clientWidth || !box.clientHeight) continue
    line.style.fontSize = ''
    let size = parseFloat(getComputedStyle(line).fontSize)
    while (size > 4 && (box.scrollHeight > box.clientHeight || line.scrollWidth > box.clientWidth)) {
      size -= 0.5
      line.style.fontSize = size + 'px'
    }
  }
}
const fitObserver = new ResizeObserver(fitWrittenCards)
fitObserver.observe(el('ward'))
fitObserver.observe(el('hud'))
document.fonts.addEventListener('loadingdone', fitWrittenCards)

function help() {
  const odds = room?.rxRules
  const sample: Card[] = [
    { id: 'sF15', rating: '10+', text: 'I see you’ve lost your voice.' },
    { id: 'cF28', rating: '10+', text: 'I screamed through the entire roller coaster line.' },
    { id: 'tF56', rating: '10+', text: 'Next time, save some for the actual ride.' },
  ]
  show(
    'How to play',
    `<div class="how">${comic(sample)}
 <p>Start with <strong>3 to 6 doctors</strong>. Pick a game mode to choose packs. Your browser remembers each mode separately. If none are checked, the default pack for that mode loads. Spectators can watch every round.</p>
 <ol><li>The <b>Attending Doctor</b> reads the symptom aloud. Draw three possible causes and pick the patient’s best excuse.</li>
 <li>Keep your five treatments between rounds. Only a play or a swap replaces a card. Tap a card to preview it privately.</li>
 <li>Before playing, tap <b>Rx</b> to swap one card per round. Each swap has a ${odds?.swapMatchPercent ?? 20}% chance of a case match if one is available.</li>
 <li>Choose <b>Play treatment</b> to submit your card face down. Each refill or swap has a ${odds?.writeInPercent ?? 5}% chance to give you a blank prescription when eligible.</li>
 <li>Tap a blank to write your ending in up to ${odds?.maxCharacters ?? 90} characters. Preview it privately before playing. Everyone can hold one blank at a time. After you play one, you can’t draw another for the next ${odds?.cooldownRounds ?? 3} rounds.</li>
 <li>The Attending reveals the shuffled endings, reads them aloud and picks the funniest. Its author scores one point.</li>
 <li>Pass the job clockwise. First to the target wins. Open <b>Case files</b> to revisit the winners.</li></ol>
 <p>Play with people you trust. Family mode checks for common profanity but can’t catch every inappropriate write-in.</p>
 <p>Playing solo? Open <b>Test lab</b> to simulate six seats or add bots in the lobby.</p></div>` +
      button('close', 'Got it', 'primary'),
  )
}
function top() {
  const r = room
  el('top').innerHTML =
    (r
      ? `<div class="strip">${button('leave', I('join'), 'icon exit', 'title="Leave room" aria-label="Leave room"')}<span class="mini">Bad <em>Doctor</em></span>
 ${button('copy', '<small>Room</small> ' + r.code + ' ' + I('copy'), 'code')}
 <span class="status">${r.phase === 'lobby' ? 'Lobby' : 'Round ' + r.round}</span><span class="status">${I('trophy')} First to ${r.target}</span>
 <span class="rating">${r.mode}</span><span class="status" title="Watching">${I('watch')}${r.watchers}</span></div>`
      : '') +
    '<div class="tools">' +
    (!local && !r ? button('home', '← Bad Lobby', 'tool', 'aria-label="Back to Bad Lobby"') : '') +
    (r ? button('history', I('file') + '<span>Case files</span>', 'tool', 'aria-label="Case files"') : '') +
    button('menu', I('menu') + '<span>Menu</span>', 'tool', 'aria-label="Menu" aria-haspopup="dialog" title="Menu"') +
    button('help', I('help') + '<span>How to play</span>', 'tool', 'aria-label="How to play"') +
    ico('sound', sound ? 'sound' : 'mute', sound ? 'Mute sound' : 'Enable sound') +
    '</div>'
}
function picks(ids: number[], active = avatar, cmd = 'avatar') {
  return ids
    .map((i) => {
      const n = doctors[i].name
      return button(
        cmd + ':' + i,
        face(i) + '<span>' + n + '</span>' + (active === i ? '<b>' + I('check') + '</b>' : ''),
        active === i ? 'picked' : '',
        'aria-label="' + n + '" title="' + n + '" aria-pressed="' + (active === i) + '"',
      )
    })
    .join('')
}
function profile(i: number) {
  inspecting = i
  const d = doctors[i]
  el('staff-info').innerHTML = `<div class="kicker">${d.field}</div><h3>${d.full}</h3><p>“${d.line}”</p>`
  el('staff-grid').innerHTML = `<div class="avatars night">${picks(roster.slice(0, 5), i, 'model')}</div>
    <div class="avatars regular">${picks(roster.slice(5), i, 'model')}</div>`
  el('photo').innerHTML = face(i)
  el('hire').textContent = 'Choose ' + d.name
  el('model').setAttribute('aria-label', d.name + ' in 3D. Drag or use left and right arrow keys to rotate.')
  preview?.setDoctor(i)
}
async function inspect() {
  show(
    'Staff directory',
    `<div class="staff-file">
    <div class="stage"><div id="photo"></div><canvas id="model" tabindex="0"></canvas>
    <small id="rotate">Loading model…</small></div>
    <div class="profile"><div id="staff-info" aria-live="polite"></div><div id="staff-grid"></div>
    ${button('hire', '', 'primary', 'id="hire"')}</div></div>`,
    true,
  )
  popup.classList.add('directory')
  profile(avatar)
  const canvas = el<HTMLCanvasElement>('model')
  try {
    const { Turntable } = await import('./ward.js')
    if (!popup.open || !canvas.isConnected) return
    preview = new Turntable(canvas, inspecting)
    el('photo').hidden = true
    el('rotate').textContent = 'Drag to rotate'
  } catch (error) {
    if (canvas.isConnected) {
      canvas.hidden = true
      el('rotate').textContent = 'Portrait · WebGL unavailable'
    }
  }
}
function entry() {
  root.className = 'home'
  updateAudio()
  el('admit').hidden = false
  el('ward').hidden = true
  el('hud').innerHTML = ''
  const host = tab === 'create'
  el('admit').innerHTML =
    `<div class="keyart" role="img" aria-label="Bad Doctor, a medical disaster party game"></div>
 <div class="board"><div class="paper"><div class="clip"></div>
 <div class="stamp">${I('plus')}<h1>Staff sign-in</h1><svg viewBox="0 0 130 40"><path d="M0 22h34l6-8 8 15 10-27 11 35 9-22 6 7h46" fill="none" stroke="currentColor" stroke-width="3"/></svg></div>
 <nav>${['create', 'join', 'watch'].map((t) => button('tab:' + t, I(t === 'create' ? 'host' : t) + textTab(t), t === tab ? 'active' : '', 'aria-pressed="' + (t === tab) + '"')).join('')}</nav>
 <form id="signin">
 ${!host ? `<label for="roomcode">Room code</label><input id="roomcode" value="${esc(code)}" maxlength="4" autocapitalize="characters" autocomplete="off" placeholder="ABCD">` : ''}
 <label for="name">Display name</label><div class="field"><input id="name" value="${esc(name)}" autocomplete="nickname" maxlength="16" placeholder="Enter your name">${ico('random', 'dice', 'Random name')}</div>
 ${
   tab !== 'watch'
     ? `<div class="staff-label"><label>Choose your doctor</label>${button('inspect', 'View in 3D', 'inspect', 'aria-haspopup="dialog"')}</div>
 <div class="avatars night">${picks(roster.slice(0, 5))}</div>
 <div class="avatars regular">${picks(roster.slice(5))}</div>`
     : ''
 }
 ${host ? `<label>Game mode</label><div class="modes">${(['10+', '18+'] as Rating[]).map((m, i) => button('mode:' + m, I(i ? 'skull' : 'family') + (i ? 'Unhinged' : 'Family') + '<small>' + m + '</small>', (mode === m ? 'picked ' : '') + (i ? 'red' : 'green'), 'aria-pressed="' + (mode === m) + '"')).join('')}</div>` : ''}
 ${tab === 'watch' ? '<p class="privacy">' + I('watch') + ' See the whole table. Hands stay private.</p>' : ''}
 <button class="primary" type="submit">${host ? 'Create room' : tab === 'watch' ? 'Watch game' : 'Join room'}</button>
 </form><div class="meta">${I('people')} 3–6 players <i></i> ${I('clock')} 15–30 min</div></div></div>`
  const input = el<HTMLInputElement>('name')
  input.oninput = () => (name = input.value)
  if (!host) {
    const c = el<HTMLInputElement>('roomcode')
    c.oninput = () => (code = c.value = c.value.toUpperCase().replace(/[^A-Z]/g, ''))
  }
  el('signin').onsubmit = (e) => {
    e.preventDefault()
    if (!name.trim()) {
      input.focus()
      toast('Enter your display name.')
      return
    }
    enter(tab)
  }
  top()
  debug()
}
function enter(op: string, ack = false) {
  send({
    op,
    name: name.trim() || (op === 'simulate' ? 'Dr. Demo' : ''),
    avatar,
    mode,
    ...((op === 'create' || op === 'simulate') ? { packs: roomPacks(mode) } : {}),
    target,
    code,
    ack,
  })
}
function debug() {
  const r = room
  el('lab').innerHTML =
    r && !r.sim
      ? ''
      : button('debug', I('lab') + ' Test lab <b>' + (simOpen ? '−' : '+') + '</b>', 'debug-toggle') +
        (simOpen
          ? `<div class="debug-body">${
              r?.sim
                ? `
 <strong>Player view</strong>${r.players.map((p) => button('view:' + p.seat, String(p.seat + 1), r.me === p.seat ? 'on' : '', 'title="' + esc(p.name) + '"')).join('')}
 ${button('view:-1', I('watch') + ' Watch mode', r.me < 0 ? 'on' : '')}
 ${button('auto', r.sim.auto ? 'Auto: on' : 'Auto: off')}${button('step', 'Step')}${button('leave', 'End test')}`
                : button('simulate', 'Simulate 6 players')
            }${button('debug', I('close'), '', 'aria-label="Collapse"')}</div>`
          : '')
  root.classList.toggle('testing', !!r?.sim && simOpen)
}
const label = ['Doctor', 'Patient', 'Doctor']
const role = ['Symptom', 'Cause', 'Bad advice']
function comic(cards: (Card | null)[], hidden = 0) {
  return (
    '<div class="comic">' +
    cards
      .map(
        (c, i) =>
          `<div class="panel p${i} ${c ? (c.kind === 'written' ? 'written' : '') : 'empty'}"><b>${i + 1} · ${label[i]}</b>${c ? art(c.id, i === 2 ? cards[0]?.id : undefined) + '<span>' + esc(c.text) + '</span>' : I(['pulse', 'help', 'pill'][i]) + '<span>' + (i === 2 && hidden ? hidden + ' received' : role[i]) + '</span>'}</div>`,
      )
      .join('') +
    '</div>'
  )
}
function cards(cs: Card[], type: string, active: boolean) {
  return (
    '<div class="hand ' +
    type +
    '">' +
    cs
      .map((c, i) =>
        button(
          'pick:' + c.id,
          '<b>' +
            I(type === 'choose' ? 'pulse' : c.kind === 'writeIn' ? 'pen' : 'pill') +
            (type === 'choose'
              ? 'Cause'
              : type === 'award'
                ? 'Ending ' + (i + 1)
                : c.kind === 'writeIn'
                  ? 'Blank Rx'
                  : active && c.id === newTreatment
                    ? 'New treatment'
                    : 'Treatment') +
            '</b><span>' +
            esc(c.text) +
            '</span>',
          (c.id === selected ? 'chosen ' : '') +
            (active && c.id === newTreatment ? 'fresh ' : '') +
            (c.kind === 'writeIn' ? 'write-in ' : c.kind === 'written' ? 'written ' : '') +
            (!active ? 'rest ' : '') +
            (c.text.length > 60 ? ' long' : ''),
          active ? 'aria-pressed="' + (c.id === selected) + '"' : 'disabled',
        ),
      )
      .join('') +
    '</div>'
  )
}
function lobby(r: Snapshot) {
  const host = r.me === r.host
  return `<div class="lobby"><div class="kicker">${local ? 'Room code' : 'Join at badlobby.com'}</div>${button('copy', r.code + I('copy'), 'big-code')}<div class="count">${r.players.length} / 6 doctors · ${r.mode === '10+' ? 'Family' : 'Unhinged'} ${r.mode}</div>
 ${
   host
     ? `<div class="targets">First to ${[3, 5, 7].map((n) => button('target:' + n, '' + n, n === r.target ? 'on' : '')).join('')}</div>
 <div class="lobby-buttons">${r.players.length < 6 ? button('bot', '+ Add bot', 'secondary') : ''}${button('start', 'Start game', 'primary', r.players.length < 3 ? 'disabled' : '')}</div>${r.players.length < 3 ? '<small>Seat at least 3 doctors to start.</small>' : ''}`
     : '<strong>Waiting for the host…</strong>'
 }</div>`
}
function render() {
  const r = room
  if (!r) return entry()
  const playing = r.phase !== 'lobby',
    judge = r.players.find((p) => p.seat === r.judge)!,
    me = r.players.find((p) => p.seat === r.me)
  const canJudge = r.me === r.judge,
    canSubmit = !!me && !canJudge && !me.submitted
  const past = r.history.at(-1),
    end = ['result', 'over'].includes(r.phase),
    award = r.phase === 'award'
  const readers = r.revealed.length
  const pickPhase =
    r.phase === 'choose' && canJudge
      ? 'choose'
      : award && canJudge
        ? 'award'
        : r.phase === 'submit' && canSubmit
          ? 'submit'
          : ''
  const action = (cmd: string, s: string) => button(cmd, s, 'primary small')
  const previewCause = pickPhase === 'choose' ? r.options?.find((c) => c.id === selected) : undefined
  const choice = pickPhase === 'submit' ? r.hand?.find((c) => c.id === selected) : undefined
  const previewAdvice = previewCard(choice)
  const choose = (id: string) => r.revealed.find((t) => t.id === id)
  let message = '',
    cta = '',
    hand = '',
    third = end ? past?.cards[2] : choose(selected) || r.revealed.at(-1)
  switch (r.phase) {
    case 'flip':
      message = canJudge ? 'Read the symptom aloud' : esc(judge.name) + ' is the Attending Doctor'
      if (canJudge) cta = action('flip', 'Flip symptom')
      break
    case 'draw':
      message = canJudge ? 'What caused it?' : esc(judge.name) + ' is drawing possible causes'
      if (canJudge) cta = action('draw', 'Draw 3 causes')
      break
    case 'choose':
      message = canJudge ? 'Pick the patient’s explanation' : esc(judge.name) + ' is choosing the cause'
      break
    case 'submit':
      message =
        (canSubmit
          ? 'Give terrible advice'
          : me?.submitted
            ? 'Treatment submitted'
            : 'Waiting for treatments') +
        ' · ' +
        r.submissions +
        '/' +
        (r.players.length - 1)
      break
    case 'read':
      message = readers ? 'Ending ' + readers + ' of ' + r.submissions : 'All treatments are in'
      if (canJudge) cta = action('reveal', readers ? 'Reveal next' : 'Reveal first')
      break
    case 'award':
      message = canJudge ? 'Pick the funniest ending' : esc(judge.name) + ' is choosing a winner'
      break
    case 'result':
      message = esc(past!.winner) + ' scores a point!'
      if (canJudge) cta = action('next', 'Next round')
      break
    case 'over':
      message = esc(past!.winner) + ' wins the game!'
      if (r.me === r.host || (r.sim && me)) cta = action('rematch', 'Play again')
      break
  }
  if (previewCause || previewAdvice) message = 'Private preview'
  if (pickPhase && selected)
    cta = action(
      'confirm:' + pickPhase,
      pickPhase === 'choose' ? 'Play cause' : pickPhase === 'award' ? 'Award point' : 'Play treatment',
    )
  if (choice?.kind === 'writeIn') {
    message = draft ? '' : 'Blank Rx'
    cta = draft ? button('write', 'Edit', 'secondary edit-rx') + cta : action('write', 'Write Rx')
  }
  if (award || (r.phase === 'read' && readers)) hand = cards(r.revealed, 'award', award && canJudge)
  else if (pickPhase === 'choose') hand = cards(r.options || [], 'choose', true)
  else if (me && playing && !end) hand = cards(r.hand || [], 'submit', !!pickPhase)
  root.className = 'room ' + (hand ? 'with-hand ' : '') + (playing ? 'playing' : 'waiting')
  el('admit').hidden = true
  el('ward').hidden = false
  top()
  debug()
  el('seating').innerHTML = Array.from({ length: 6 }, (_, i) => {
    const p = r.players.find((q) => q.seat === i),
      j = i === r.judge && playing
    return `<div class="seat s${i} ${j ? 'judge' : ''} ${p ? '' : 'vacant'}">${p ? `${j ? '<strong>Attending</strong>' : ''}${face(p.avatar)}<span>${i + 1} · ${esc(p.name)}${p.seat === r.me ? ' (you)' : p.bot ? ' · bot' : p.away ? ' · away' : ''}</span>${p.submitted && !end ? I('check') : ''}<b>${p.score}</b>` : face(11) + (i + 1) + ' · Open'}</div>`
  }).join('')
  const deck = (type: string, title: string, cmd: string, status = '') =>
    button(
      cmd || 'deck',
      I(type === 'rx' ? 'pill' : 'pulse') +
        '<span>' +
        title +
        '</span>' +
        (status ? '<small>' + status + '</small>' : ''),
      'deck ' + type + (cmd ? ' ready' : ''),
      'aria-label="' +
        title +
        ' deck' +
        (status ? ' · ' + status : '') +
        '"' +
        (status === 'Used' ? ' disabled' : cmd === 'askSwap' ? ' aria-haspopup="dialog"' : ''),
    )
  const decks = playing
    ? deck('case', 'Case', canJudge && ['flip', 'draw'].includes(r.phase) ? r.phase : '') +
      deck(
        'rx',
        'Rx',
        r.canSwap && previewAdvice ? 'askSwap' : '',
        pickPhase === 'submit' ? (r.canSwap ? 'Swap' : 'Used') : '',
      )
    : ''
  el('center').innerHTML = playing
    ? button(
        'zoom',
        comic([r.symptom, previewCause || r.cause, previewAdvice || third || null], r.submissions),
        'zoom',
        'aria-label="Enlarge comic"',
      )
    : lobby(r)
  const away = r.players.filter((q) => q.away || (q.bot && !playing))
  const extra =
    !r.sim && me
      ? away
          .map((p) =>
            p.seat === r.host
              ? button('takeover', 'Take over hosting', 'minor')
              : r.host === me.seat
                ? button('replace:' + p.seat, (playing ? 'Substitute ' : 'Remove ') + esc(p.name), 'minor')
                : '',
          )
          .join('')
      : ''
  el('hud').innerHTML =
    decks +
    `<div class="turn">${!me ? '<strong class="watching">' + I('watch') + ' Watching</strong>' : ''}<span aria-live="polite">${message}</span>${cta}${extra}</div>` +
    hand +
    (pickPhase === 'choose'
      ? button('myhand', 'My hand', 'peek')
      : (award && me) || (r.phase === 'read' && readers && me)
        ? button('myhand', 'My hand', 'peek')
        : '')
  if (modal === 'Current case') zoom()
  fitWrittenCards()
  if (ward) ward.update(r)
  else if (!loadingWard && !el('ward').classList.contains('flat')) {
    loadingWard = true
    import('./ward.js')
      .then(({ Ward }) => {
        if (!room) return
        ward = new Ward(el('table'))
        ward.update(room)
      })
      .catch((e) => {
        console.warn(e)
        el('ward').classList.add('flat')
        if (room) render()
      })
      .finally(() => (loadingWard = false))
  }
}
function zoom() {
  const r = room!
  show(
    'Current case',
    comic(
      [
        r.symptom,
        r.cause || r.options?.find((c) => c.id === selected) || null,
        r.phase === 'submit'
          ? previewCard(r.hand?.find((c) => c.id === selected)) || null
          : ['result', 'over'].includes(r.phase)
            ? r.history.at(-1)?.cards[2] || null
            : r.revealed.find((t) => t.id === selected) || r.revealed.at(-1) || null,
      ],
      r.submissions,
    ),
    true,
  )
}
function history() {
  show(
    'Case files',
    room!.history.length
      ? room!.history
          .slice()
          .reverse()
          .map((h) => '<h3>Round ' + h.round + ' · ' + esc(h.winner) + '</h3>' + comic(h.cards))
          .join('')
      : '<p>Winning comics will be filed here after each round.</p>',
    true,
  )
}
function logout() {
  token = ''
  liveCode = ''
  sessionStorage.removeItem('bd-auth')
  sessionStorage.removeItem('bd-room')
  room = undefined
  feed?.close()
  feed = undefined
  if (!local) window.history.replaceState({}, '', '/bad-doctor')
  ward?.dispose()
  ward = undefined
  selected = ''
  draft = ''
  newTreatment = ''
  simOpen = false
  popup.close()
  entry()
}
function accept(r: Snapshot) {
  if (room && r.rev < room.rev) return
  const before = room
  if (before && r.rev !== before.rev) {
    const { rev: _prev, ...prev } = before,
      { rev: _next, ...next } = r
    // Keep scroll, focus and selections stable on presence-only updates.
    if (JSON.stringify(prev) === JSON.stringify(next)) {
      room = r
      return
    }
  }
  if (before && before.phase !== r.phase && ['result', 'over'].includes(r.phase)) {
    beep(440, 0.2)
    beep(660, 0.22, 0.13)
    beep(880, 0.35, 0.25)
  }
  const sameTurn = before?.phase === r.phase && before.me === r.me && before.round === r.round
  const swapped =
    sameTurn && before.canSwap && !r.canSwap && !r.players.find((p) => p.seat === r.me)?.submitted
  if (!sameTurn || (selected && r.phase === 'submit' && !r.hand?.some((c) => c.id === selected))) {
    selected = ''
    newTreatment = ''
  }
  if (
    !sameTurn ||
    !r.hand?.some((c) => c.kind === 'writeIn') ||
    r.players.find((p) => p.seat === r.me)?.submitted
  )
    draft = ''
  if (
    popup.open &&
    modal === writePrompt &&
    (!sameTurn || !selected || r.players.find((p) => p.seat === r.me)?.submitted)
  )
    popup.close()
  if (swapped) {
    newTreatment = r.hand?.find((c, i) => c.id !== before.hand?.[i].id)?.id || ''
    beep(610, 0.1)
  }
  if (popup.open && (before?.me !== r.me || (modal === swapPrompt && (!sameTurn || !r.canSwap || !selected))))
    popup.close()
  const oldHand = el('hud').querySelector('.hand')?.scrollLeft || 0
  room = r
  if (!before) updateAudio()
  render()
  if (before?.me === r.me && before?.phase === r.phase) {
    const hand = el('hud').querySelector('.hand')
    if (hand) hand.scrollLeft = oldHand
  }
  if (
    before &&
    before.round === r.round &&
    before.me === r.me &&
    !matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    const panel =
      before.symptom?.id !== r.symptom?.id
        ? 0
        : before.cause?.id !== r.cause?.id
          ? 1
          : r.revealed.length > before.revealed.length || r.history.length > before.history.length
            ? 2
            : -1
    if (panel !== -1) {
      el('center')
        .querySelector('.p' + panel)
        ?.animate(
          [
            { transform: 'perspective(500px) rotateY(89deg) scale(.86)' },
            { transform: 'perspective(500px) rotateY(0deg)' },
          ],
          { duration: 365, easing: 'ease-out' },
        )
      beep(510, 0.12, 0.09)
    }
    if (swapped) {
      el('hud')
        .querySelector('.fresh')
        ?.animate([{ transform: 'perspective(450px) rotateY(82deg)' }, { transform: 'none' }], {
          duration: 340,
          easing: 'ease-out',
        })
    }
    if (swapped || before.submissions < r.submissions) {
      el('hud')
        .querySelector('.rx')
        ?.animate([{ transform: 'translateY(-15px) rotate(16deg)' }, { transform: 'rotate(6deg)' }], {
          duration: 440,
          easing: 'ease-out',
        })
      if (!swapped) beep(295, 0.075)
    }
  }
}
async function send(cmd: Command) {
  const poll = cmd.op === 'poll'
  if (poll ? polling || locked || !token : locked) return
  if (poll) polling = true
  else locked = true
  const original = token
  try {
    const resp = await fetch('/api/room', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ auth: token, code: liveCode, round: room?.round, ...cmd }),
      signal: AbortSignal.timeout(10000),
    })
    const data = await resp.json()
    if (poll && (original !== token || locked)) return
    if (data.error) {
      if (data.error === 'ADULT') {
        show(
          'Adults only',
          '<p>Unhinged rooms allow explicit jokes and adult language. You must be 18 or older to enter.</p>' +
            button('adult', 'I’m 18+ · Continue', 'primary'),
        )
        return
      }
      if (data.error === 'SESSION' || (poll && data.error.startsWith('Room not found'))) {
        logout()
        toast('Room closed or seat released.')
        return
      }
      toast(data.error)
      return
    }
    if (data.left) {
      logout()
      return
    }
    const r: Snapshot = data.state
    if (data.auth) {
      token = data.auth
      liveCode = r.code
      el('ward').classList.remove('flat')
      sessionStorage.setItem('bd-auth', token)
      sessionStorage.setItem('bd-room', r.code)
      if (!local) window.history.replaceState({}, '', '/bad-doctor?room=' + r.code)
      if (name.trim()) localStorage.setItem('bd-name', name.trim())
      localStorage.setItem('bd-avatar', String(avatar))
      simOpen = !!r.sim
    }
    if (local && !feed) {
      feed = new EventSource('/api/feed?code=' + r.code)
      feed.onmessage = (e) => {
        if (+e.data > (room?.rev || 0)) send({ op: 'poll' })
      }
    }
    if (
      !room ||
      !poll ||
      room.rev !== r.rev ||
      room.watchers !== r.watchers ||
      room.players.some((p, i) => p.away !== r.players[i]?.away)
    )
      accept(r)
  } catch (e) {
    console.error(e)
    if (cmd.op === 'leave') logout()
    if (!poll || Date.now() - lastError > 12000) {
      toast('Connection interrupted. ' + (token ? 'Reconnecting…' : 'Try again.'))
      lastError = Date.now()
    }
  } finally {
    if (poll) polling = false
    else locked = false
  }
}
root.addEventListener('click', async (e) => {
  const b = (e.target as Element).closest<HTMLButtonElement>('button[data-do]')
  if (!b || b.disabled) return
  const [op, arg, value] = b.dataset.do!.split(':')
  if (op !== 'sound' && op !== 'audio') beep(420, 0.05)
  switch (op) {
    case 'home':
      location.assign('/')
      break
    case 'tab':
      tab = arg
      entry()
      break
    case 'random':
      name = [
        'Dr. Sue Flay',
        'Dr. Mal Practice',
        'Dr. Bill Twice',
        'Doc Holiday',
        'Dr. O. No',
        'Dr. Payne',
        'Dr. Whoops',
      ].filter((n) => n !== name)[Math.floor(Math.random() * 6)]
      el<HTMLInputElement>('name').value = name
      break
    case 'mode':
      mode = arg as Rating
      entry()
      el('signin').querySelector<HTMLButtonElement>('.modes .picked')?.focus({ preventScroll: true })
      settings(mode, true)
      break
    case 'menu':
      settings(room?.mode ?? mode)
      break
    case 'audio':
      changeAudio(b, arg, value)
      updateAudio()
      beep(420, 0.05)
      break
    case 'preset':
    case 'packs':
    case 'pack':
      if (room) break
      if (op === 'preset') settings(arg as Rating)
      else changePacks(editingMode, arg)
      popup.querySelector<HTMLButtonElement>('[data-do="' + b.dataset.do + '"]')?.focus({ preventScroll: true })
      break
    case 'inspect':
      await inspect()
      break
    case 'model':
      profile(+arg)
      popup.querySelector<HTMLButtonElement>('[data-do="model:' + arg + '"]')?.focus({ preventScroll: true })
      break
    case 'hire':
    case 'avatar':
      avatar = op === 'hire' ? inspecting : +arg
      if (popup.open) popup.close()
      entry()
      el('signin').querySelector<HTMLButtonElement>('.avatars .picked')?.focus({ preventScroll: true })
      break
    case 'sound':
      sound = !sound
      localStorage.setItem('bd-muted', sound ? 'no' : 'yes')
      updateAudio()
      beep()
      top()
      break
    case 'debug':
      simOpen = !simOpen
      debug()
      break
    case 'simulate':
      enter('simulate')
      break
    case 'adult':
      popup.close()
      enter(tab, true)
      break
    case 'close':
      popup.close()
      break
    case 'help':
      help()
      break
    case 'history':
      history()
      break
    case 'zoom':
      zoom()
      break
    case 'myhand':
      show('Your treatments', cards(room!.hand || [], 'submit', false), true)
      fitWrittenCards()
      break
    case 'pick': {
      if (locked) break
      const scroller = b.closest('.hand')!
      const offset = scroller.scrollLeft
      newTreatment = ''
      selected = selected === arg ? '' : arg
      render()
      const next = el('hud').querySelector('.hand')
      if (next) {
        next.scrollLeft = offset
        next.querySelector<HTMLButtonElement>('.chosen')?.focus({ preventScroll: true })
      }
      if (
        selected &&
        room?.phase === 'submit' &&
        room.hand?.some((c) => c.id === selected && c.kind === 'writeIn')
      )
        writePrescription()
      break
    }
    case 'write':
      writePrescription()
      break
    case 'previewRx': {
      if (!popup.open || modal !== writePrompt || !selected) break
      const c = room?.hand?.find((t) => t.id === selected)
      const text = cleanPrescription(el<HTMLTextAreaElement>('rx-line').value)
      if (c?.kind !== 'writeIn' || !c.limit || prescriptionError(text, c.limit, room?.mode === '10+')) break
      draft = text
      const left = el('hud').querySelector('.hand')?.scrollLeft ?? 0
      popup.close()
      render()
      const hand = el('hud').querySelector('.hand')
      if (hand) hand.scrollLeft = left
      el('hud').querySelector<HTMLButtonElement>('.edit-rx')?.focus({ preventScroll: true })
      break
    }
    case 'askSwap':
      if (!locked) askSwap()
      break
    case 'swap':
      if (!locked && room?.canSwap && selected === arg && popup.open && modal === swapPrompt) {
        popup.close()
        await send({ op: 'swap', id: arg })
        el('hud').querySelector<HTMLButtonElement>('.fresh')?.focus({ preventScroll: true })
      }
      break
    case 'confirm':
      if (arg === 'submit' && room?.hand?.some((c) => c.id === selected && c.kind === 'writeIn')) {
        if (draft) send({ op: arg, id: selected, prescription: draft })
        else writePrescription()
      } else if (selected) send({ op: arg, id: selected })
      break
    case 'view':
    case 'replace':
      send({ op, seat: +arg })
      break
    case 'target':
      target = +arg
      send({ op, target })
      break
    case 'leave':
      show(
        'Leave room?',
        (room?.sim
          ? '<p>End this private simulation?</p>'
          : '<p>Your seat will be released. During a match, a bot will finish your turns.</p>') +
          button('exit', 'Leave room', 'primary'),
      )
      break
    case 'exit':
      send({ op: 'leave' })
      break
    case 'copy':
      try {
        await navigator.clipboard.writeText(room!.code)
        toast('Room code copied')
      } catch {
        toast('Room code: ' + room!.code)
      }
      break
    case 'deck':
      toast(
        b.classList.contains('rx')
          ? room?.canSwap
            ? 'Select a treatment, then tap Rx to swap it.'
            : 'Players can swap one card before playing their treatment each round.'
          : 'The Attending draws a symptom and three possible causes here.',
      )
      break
    default:
      send({ op })
  }
})
// Try autoplay where allowed. A click anywhere or typing a name unlocks other browsers.
document.addEventListener('click', unlockAudio, true)
document.addEventListener('keydown', unlockAudio, true)
if (sound && !token && (audioEnabled('music') || audioEnabled('announcements'))) initAudio()
entry()
if (token) send({ op: 'poll' })
setInterval(() => {
  if (token && !document.hidden) send({ op: 'poll' })
}, local ? 850 : 1600)
document.addEventListener('visibilitychange', () => {
  updateAudio()
  if (!document.hidden && token) send({ op: 'poll' })
})
