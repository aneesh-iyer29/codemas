/**
 * Suggested house names (gingerbread.md §3.9): {Adjective} {Noun} from 20 × 20 curated words. A test checks that all
 * 400 pass `houseNameProblem` (and the server's check in tests/gingerbread/db.sql).
 */

export const NAME_ADJECTIVES: readonly string[] = [
  'Peppermint',
  'Gumdrop',
  'Frosted',
  'Sugarplum',
  'Cinnamon',
  'Honey',
  'Maple',
  'Snowy',
  'Toffee',
  'Caramel',
  'Ginger',
  'Velvet',
  'Starlit',
  'Cocoa',
  'Marzipan',
  'Jolly',
  'Twinkle',
  'Nutmeg',
  'Candied',
  'Frosty',
]

export const NAME_NOUNS: readonly string[] = [
  'Palace',
  'Cottage',
  'Manor',
  'Lodge',
  'Chalet',
  'Nook',
  'Hideaway',
  'Cabin',
  'Villa',
  'Hall',
  'Tower',
  'Retreat',
  'Haven',
  'Burrow',
  'Castle',
  'Hollow',
  'Inn',
  'Bungalow',
  'Keep',
  'Den',
]

/** The name for a seed (any integer): the same seed always gives the same name. */
export function suggestName(seed: number): string {
  const n = (Number.isFinite(seed) ? Math.abs(Math.trunc(seed)) : 0) % (NAME_ADJECTIVES.length * NAME_NOUNS.length)
  return `${NAME_ADJECTIVES[n % NAME_ADJECTIVES.length]} ${NAME_NOUNS[Math.floor(n / NAME_ADJECTIVES.length)]}`
}

/** Every suggestion, for the tests. */
export const allNames = () => Array.from({ length: NAME_ADJECTIVES.length * NAME_NOUNS.length }, (_, i) => suggestName(i))
