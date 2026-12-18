// Only pack metadata is shipped to the browser. All card text stays on the server.
export type Rating = '10+' | '18+'
export const catalog = [
  { id: 'default-18', group: 'Default', rating: '18+' },
  { id: 'default-10', group: 'Default', rating: '10+' },
  { id: 'christmas-18', group: 'Christmas', rating: '18+' },
  { id: 'christmas-10', group: 'Christmas', rating: '10+' },
] as const
export type PackId = (typeof catalog)[number]['id']

export function allowedPacks(mode: Rating) {
  return catalog.filter((pack) => pack.rating === '10+' || mode === '18+')
}
export function defaultPack(mode: Rating): PackId {
  return mode === '18+' ? 'default-18' : 'default-10'
}
// An explicit empty list can be displayed as "Select none" in the editor.
// Only known, mode-appropriate IDs ever reach a room.
export function selectedPacks(mode: Rating, input: unknown): PackId[] {
  if (!Array.isArray(input)) return [defaultPack(mode)]
  return allowedPacks(mode).filter((p) => input.includes(p.id)).map((p) => p.id)
}
export function effectivePacks(mode: Rating, input: unknown): PackId[] {
  const chosen = selectedPacks(mode, input)
  return chosen.length ? chosen : [defaultPack(mode)]
}
