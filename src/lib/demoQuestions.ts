import type { HideSpot } from './types'

/** The local demo's puzzles (backend.ts's local backend, and the puzzles page in dev): made-up practice, never the real ones. */
export const DEMO_QUESTIONS: Record<number, { title: string; clue: string; hide: HideSpot; prompt: string; pdf?: string; answer: string }> = {
  1: {
    title: 'Day 1: First Light',
    clue: 'Before you go anywhere, check in at town hall. Someone left a letter on the doorstep.',
    hide: { poi: 'spawn', x: 16.6, y: 0, z: 25.5 }, // on the town hall's doorstep, 2 m out from the doors
    prompt: 'Every Codebuster starts somewhere. Decode this Caesar shift to begin:\n\nPHUUB FRGHPDV',
    answer: 'MERRY CODEMAS',
  },
  2: {
    title: 'Day 2: Carved in Stone',
    clue: 'Four faces keep watch at twelve o\'clock. Look around their feet.',
    hide: { poi: 'rushmore', spot: 'plaque' },
    prompt: 'Atbash, like the faces looking back at you:\n\nHMLDUOZPV',
    answer: 'SNOWFLAKE',
  },
  3: {
    title: 'Day 3: Bacon for Breakfast',
    clue: 'Not every present is under the tree. Walk around it and look between the boxes.',
    hide: { poi: 'tree', x: -7, y: 0, z: 11.5 },
    prompt: 'Baconian, letters A and B:\n\nAABBB AABAA ABABA ABABA ABBAB',
    answer: 'HELLO',
  },
}
