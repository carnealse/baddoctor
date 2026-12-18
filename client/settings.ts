import { icon as I } from './icons'
import { allowedPacks, catalog, effectivePacks, selectedPacks, type Rating, type PackId } from '../packs'

const channels = [
  { id: 'announcements', name: 'Hospital Announcements', icon: 'speaker' },
  { id: 'music', name: 'Music', icon: 'music' },
  { id: 'fx', name: 'Sound FX', icon: 'sound' },
] as const
type Channel = (typeof channels)[number]['id']
export const audioEnabled = (id: Channel) => localStorage.getItem('bd-audio-' + id) !== 'off'
const key = (mode: Rating) => 'bd-packs-' + mode
function preferences(mode: Rating) {
  try {
    return selectedPacks(mode, JSON.parse(localStorage.getItem(key(mode)) || 'null'))
  } catch {
    return effectivePacks(mode, null)
  }
}
export const roomPacks = (mode: Rating) => effectivePacks(mode, preferences(mode))

function audioControls(muted: boolean) {
  return `<section class="audio-list" aria-label="Audio">
    ${channels.map(({ id, name, icon }) => `<div class="audio-row">
      ${I(icon)}<div>${name}${id === 'fx' ? '' : '<small>Main menu only</small>'}</div>
      <div class="sound-pair" role="group" aria-label="${name}">
        ${['on','off'].map(value => `<button type="button" data-do="audio:${id}:${value}"
          aria-label="${name} ${value}" aria-pressed="${audioEnabled(id) === (value === 'on')}">${value}</button>`).join('')}
      </div></div>`).join('')}
    ${muted ? '<p class="pack-note">Quick mute is on. Use the speaker button to hear sound.</p>' : ''}
  </section>`
}

const modeName = (mode: Rating) => mode === '10+' ? 'Family' : 'Unhinged'
function packRows(mode: Rating, chosen: PackId[], readOnly = false) {
  const list = allowedPacks(mode).filter(p => !readOnly || chosen.includes(p.id))
  return [...new Set(list.map(p => p.group))].map(group => `
    <div class="pack-row" role="group" aria-label="${group}">
      ${I(group === 'Christmas' ? 'tree' : 'file')}<strong>${group}</strong>
      ${list.filter(p => p.group === group).map(p => `<button type="button"
        class="pack-choice ${p.rating === '10+' ? 'family-pack' : 'adult-pack'}"
        data-do="pack:${p.id}" aria-label="${group} ${p.rating}" aria-pressed="${chosen.includes(p.id)}"
        ${readOnly ? 'disabled' : ''}><i>${I('check')}</i>${p.rating}</button>`).join('')}
    </div>`).join('')
}

// The host's mode picker edits one mode. The menu can edit either preset
// without changing the selected room mode. Live rooms keep their original cards.
export function settingsBody(mode: Rating, muted: boolean, packsOnly: boolean, live?: PackId[]) {
  const heading = live ? 'Room packs' : 'Load packs'
  return (packsOnly ? '' : audioControls(muted)) +
    `<section class="pack-list" aria-label="${heading}">
      ${packsOnly ? '' : `<h3>${heading}</h3>`}
      ${packsOnly || live ? `<div class="pack-mode">${I(mode === '10+' ? 'family' : 'skull')} ${modeName(mode)} ${mode}</div>`
        : `<div class="modes pack-tabs">${(['10+', '18+'] as const).map(m =>
          `<button type="button" class="${mode === m ? 'picked ' : ''}${m === '10+' ? 'green' : 'red'}"
            data-do="preset:${m}" aria-pressed="${mode === m}">${I(m === '10+' ? 'family' : 'skull')}${modeName(m)}</button>`).join('')}</div>`}
      <div id="pack-options">${packOptions(mode, live)}</div>
    </section>
    <button type="button" class="primary" data-do="close">Done</button>`
}

function packOptions(mode: Rating, live?: PackId[]) {
  if (live) return packRows(mode, live, true)
  const chosen = preferences(mode)
  const note = !chosen.length ? `No packs selected. This game will use Default ${mode}.`
    : mode === '10+' ? 'Family only loads 10+ cards.' : 'Only checked packs will be dealt.'
  return (mode === '18+' ? `<div class="pack-actions">
    <button type="button" data-do="packs:all">Select all</button>
    <button type="button" data-do="packs:none">Select none</button></div>` : '') +
    packRows(mode, chosen) + `<p class="pack-note" role="status">${note}</p>`
}

export function changePacks(mode: Rating, arg: string) {
  const list = preferences(mode)
  const pick = catalog.find(p => p.id === arg)
  const updated = arg === 'all' ? allowedPacks(mode).map(p => p.id) :
    arg === 'none' ? [] : !pick ? list :
      list.includes(pick.id) ? list.filter(id => id !== pick.id) : [...list, pick.id]
  localStorage.setItem(key(mode), JSON.stringify(selectedPacks(mode, updated)))
  document.getElementById('pack-options')!.innerHTML = packOptions(mode)
}

export function changeAudio(button: HTMLButtonElement, id: string, value: string) {
  if (!channels.some(c => c.id === id) || !['on', 'off'].includes(value)) return
  localStorage.setItem('bd-audio-' + id, value)
  for (const option of button.parentElement!.querySelectorAll('button'))
    option.setAttribute('aria-pressed', String(option === button))
}
