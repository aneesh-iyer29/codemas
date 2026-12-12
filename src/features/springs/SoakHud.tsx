/**
 * The soak's HUD (springs.md §3.8, §7.1): "Get out" in the dock (E on a keyboard; the capsule's × does the same), and
 * a warm vignette at the edges of the view while you soak.
 */
import { HudSlot, type ActivityCtx } from '../../activity'
import type { SoakParams } from './defs'
import DockButton from './DockButton'

export default function SoakHud({ ctx }: { ctx: ActivityCtx<SoakParams> }) {
  return (
    <>
      <style>{CSS}</style>
      <HudSlot name="layer">
        <div className="springs-warm" aria-hidden />
      </HudSlot>
      <DockButton label="Get out" onPress={() => ctx.end('button')} />
    </>
  )
}

const CSS = `
.springs-warm { position: absolute; inset: 0; pointer-events: none;
  background: radial-gradient(ellipse 82% 78% at 50% 50%, rgb(255 186 140 / 0) 58%, rgb(255 168 118 / 0.3) 100%);
  animation: springs-warm-in 0.6s ease-out both; }
@keyframes springs-warm-in { from { opacity: 0; } to { opacity: 1; } }
@media (prefers-reduced-motion: reduce) { .springs-warm { animation: none; } }
`
