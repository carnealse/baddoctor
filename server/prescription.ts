// Shared between the private editor and the server. Keep text plain and single-paragraph.
export function cleanPrescription(input: string) {
  return input.normalize('NFC').replace(/\s+/gu, ' ').trim()
}

export function prescriptionError(text: string, limit: number, family: boolean) {
  if (!text || !/[^\p{C}\p{Z}\p{M}]/u.test(text)) return 'Write a prescription first.'
  if (Array.from(text).length > limit) return 'Keep it to ' + limit + ' characters.'
  if (/[\p{Cc}\p{Cs}\u202a-\u202e\u2066-\u2069]/u.test(text)) return 'Please use plain text.'
  // A basic profanity check, not comprehensive moderation of player-written jokes.
  if (
    family &&
    /\b(fuck\w*|shit\w*|bullshit|asshole|bitch\w*|cunt\w*|dick\w*|cock\w*|porn\w*|sex\w*|pussy|motherfuck\w*)\b/i.test(
      text.normalize('NFKC'),
    )
  )
    return 'Keep it family friendly. Try different wording.'
  return ''
}
