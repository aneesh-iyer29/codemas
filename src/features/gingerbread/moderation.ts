/**
 * House names (gingerbread.md §3.9, build-gingerbread.md change 4): instant feedback in the name sheet. The server's
 * trigger in 0007_gingerbread.sql is the real check (normalize_handle and banned_terms, as for usernames, plus links).
 * This builds its own obscenity matcher: src/lib/moderation.ts doesn't export its own.
 */
import { RegExpMatcher, englishDataset, englishRecommendedTransformers } from 'obscenity'
import { LIMITS, cleanName } from './format'

const matcher = new RegExpMatcher({ ...englishDataset.build(), ...englishRecommendedTransformers })

/** Letters, digits, spaces and ' - . , ! & ? (gingerbread.md §3.9). */
const ALLOWED = /^[\p{L}\p{N} '\-.,!&?]+$/u
const LINK = /(https?:|www\.|\.(com|net|org|io|gg|xyz)\b|@)/i

export const NAME_EMPTY = 'Give your house a name.'
export const NAME_LONG = `At most ${LIMITS.name} characters.`
export const NAME_BLOCKED = 'Try a different name.'
export const NAME_CHARS = "Use letters, numbers and ' - . , ! & ? only."

/** The problem with a house name, or null when it's fine. Never names the word it caught. */
export function houseNameProblem(raw: string): string | null {
  const name = cleanName(raw)
  if (!name) return NAME_EMPTY
  if ([...name].length > LIMITS.name) return NAME_LONG
  if (LINK.test(name)) return NAME_BLOCKED
  if (!ALLOWED.test(name)) return NAME_CHARS
  const squeezed = name.replace(/[^\p{L}\p{N}]/gu, '')
  if (matcher.hasMatch(name) || (squeezed && matcher.hasMatch(squeezed))) return NAME_BLOCKED
  return null
}
