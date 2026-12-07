import { RegExpMatcher, englishDataset, englishRecommendedTransformers } from 'obscenity'

// Instant feedback while typing. The database trigger (banned_terms) is the real enforcement.
const matcher = new RegExpMatcher({ ...englishDataset.build(), ...englishRecommendedTransformers })

export function usernameProblem(name: string): string | null {
  if (name.length < 3) return 'At least 3 characters.'
  if (name.length > 20) return 'At most 20 characters.'
  if (!/^[A-Za-z0-9_]+$/.test(name)) return 'Letters, numbers and underscores only.'
  if (matcher.hasMatch(name) || matcher.hasMatch(name.replace(/_/g, ' '))) return 'Pick a different username.'
  return null
}

export function nameProblem(name: string): string | null {
  const t = name.trim()
  if (!t) return 'Enter your name.'
  if (t.length > 60) return 'At most 60 characters.'
  return null
}
