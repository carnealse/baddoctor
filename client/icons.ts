const paths: Record<string, string> = {
  menu: '<path d="M3 6h3m4 0h11M3 12h11m4 0h3M3 18h5m4 0h9"/><circle cx="8" cy="6" r="2"/><circle cx="16" cy="12" r="2"/><circle cx="10" cy="18" r="2"/>',
  music: '<path d="M8 17V6l12-3v12M8 10l12-3"/><ellipse cx="5" cy="18" rx="3" ry="2.5"/><ellipse cx="17" cy="16" rx="3" ry="2.5"/>',
  speaker: '<path d="M3 9h6l10-5v15l-10-5H3zM9 9v5M5 14l2 6h4l-2-6M22 10v3"/>',
  tree: '<path d="M12 2 5 10h3l-5 7h18l-5-7h3zM12 17v5"/>',
  pen: '<path d="M4 16 16 4a2.8 2.8 0 0 1 4 4L8 20l-5 1zM14 6l4 4M4 16l4 4"/>',
  plus: '<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z" fill="currentColor"/>',
  sound: '<path d="M4 9h3l5-5v16l-5-5H4zM16 8q4 4 0 8M19 5q7 7 0 14"/>',
  mute: '<path d="M4 9h3l5-5v16l-5-5H4zM16 9l6 6m0-6-6 6"/>',
  help: '<circle cx="12" cy="12" r="9.5"/><path d="M9 9a3 3 0 1 1 4 3c-1 .5-1 1-1 2m0 3h.01"/>',
  host: '<path d="M3 6l5 4 4-7 4 7 5-4-2 11H5zM6 20h12"/>',
  join: '<path d="M14 4h6v16h-6M3 12h12M10 7l5 5-5 5"/>',
  watch: '<path d="M1 12Q12 -4 23 12Q12 28 1 12Z"/><circle cx="12" cy="12" r="3"/>',
  dice: '<g transform="rotate(12 12 12)"><rect x="3" y="3" width="18" height="18" rx="3"/><path stroke-width="3" d="M8 8h.01M16 8h.01M12 12h.01M8 16h.01M16 16h.01"/></g>',
  check: '<path stroke-width="3" d="m4 12 5 5L20 6"/>',
  family: '<circle cx="12" cy="12" r="10"/><path d="M8 14q4 6 8 0M9 8v1m6-1v1"/>',
  skull:
    '<path d="M7 16a8.6 8.6 0 1 1 10 0v5H7zM10 18v3m4-3v3"/><path d="M6 9l5 2q-5 5-5-2m12 0-5 2q5 5 5-2" fill="currentColor"/>',
  lab: '<path d="M8 3h8m-6 0v7l-6 9q-1 2 2 2h12q3 0 2-2l-6-9V3M8 14h8"/>',
  close: '<path d="M5 5l14 14M5 19 19 5"/>',
  copy: '<rect x="8" y="8" width="12" height="14" rx="2"/><path d="M5 16H3V2h12v3"/>',
  file: '<path d="M8 5H4v16h16V5h-4M8 3h8v4H8zM8 12h8m-8 4h5"/>',
  people: '<circle cx="9" cy="8" r="4"/><path d="M2 21v-2a7 6 0 0 1 14 0v2m0-17q7 3 0 8m2 2q4 1 4 7"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  trophy: '<path d="M6 3h12v6q0 7-6 7T6 9zM6 5H2q0 7 4 7m12-7h4q0 7-4 7m-6 4v5m-5 0h10"/>',
  pulse: '<path d="M1 13h5l3-9 5 16 3-10 2 3h4"/>',
  pill: '<g transform="rotate(45 12 12)"><rect x="7" y="1" width="10" height="22" rx="5"/><path d="M7 12h10"/></g>',
}
export const icon = (name: string) =>
  '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' +
  paths[name] +
  '</svg>'
export const face = (i: number) =>
  '<i aria-hidden="true" class="face' + (i >= 6 ? ' night-face' : '') + '" style="background-position:' +
    (i % 3) * 50 + '% ' + (i % 6 >= 3 ? 100 : 0) + '%"></i>'
export const esc = (t: string) =>
  t
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
export function art(id: string, doctorId?: string) {
  const col = (Number((doctorId || id).slice(2)) + 1) % 4,
    row = 'cst'.indexOf(id[0])
  return (
    '<div class="art" aria-hidden="true" style="background-position:' +
    (col * 100) / 3 +
    '% ' +
    row * 50 +
    '%"></div>'
  )
}
