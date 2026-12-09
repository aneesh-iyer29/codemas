/**
 * Sound effects (FEATURES.md §2.15): features register named, synthesized sounds and play them by name. Every call is a
 * no-op while sound is switched off (`SOUND_ENABLED` in audio.ts, false for launch) or the player has muted it, so
 * features can call `sfx()` freely. No audio files: each sound builds its own WebAudio nodes.
 */
import { SOUND_ENABLED } from './audio'
import { useGame } from './store'

/** Whatever a sound wants from its caller: a volume, a pitch, a position. */
export type SfxOptions = Record<string, unknown>
/** Builds and starts one playback: connect what you make to `out` and schedule it from `ac.currentTime`. */
export type SfxPlayer = (ac: AudioContext, out: AudioNode, o?: SfxOptions) => void

const players = new Map<string, SfxPlayer>()
let ac: AudioContext | null = null
let out: GainNode | null = null

/** Registers a sound under `name` (a later registration replaces it). Returns the unregister. */
export function registerSfx(name: string, play: SfxPlayer): () => void {
  players.set(name, play)
  return () => {
    if (players.get(name) === play) players.delete(name)
  }
}

/** Plays a registered sound. Does nothing while sound is off or muted, or for an unknown name; never throws. */
export function sfx(name: string, o?: SfxOptions): void {
  if (!SOUND_ENABLED || useGame.getState().muted) return
  const play = players.get(name)
  if (!play) return
  try {
    if (!ac) {
      ac = new AudioContext()
      out = ac.createGain()
      out.gain.value = 0.9
      out.connect(ac.destination)
    }
    if (ac.state === 'suspended') void ac.resume()
    play(ac, out!, o)
  } catch (e) {
    console.warn(`[codemas] sfx ${name} failed`, e)
  }
}
