/** Small shared helpers for activities and features (FEATURES.md §2.8, §2.15). */
import { Component, type ErrorInfo, type ReactNode } from 'react'
import { useGame } from '../lib/store'

let reducedQuery: MediaQueryList | null = null
/** Whether the player asked for less motion. Every fade, shake and idle animation checks it. */
export function prefersReducedMotion(): boolean {
  if (typeof matchMedia === 'undefined') return false
  reducedQuery ??= matchMedia('(prefers-reduced-motion: reduce)')
  return reducedQuery.matches
}

type BoundaryProps = { title: string; onError: () => void; children?: ReactNode }

/**
 * Wraps a running activity's Hud and World. An error inside ends the activity (`'error'`) and shows one toast
 * ("{Title} needs a moment" / "Try again in a bit."), instead of taking the whole game down.
 */
export class ActivityBoundary extends Component<BoundaryProps, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error(`[codemas] ${this.props.title} failed`, error, info.componentStack)
    useGame.getState().toast({ title: `${this.props.title} needs a moment`, body: 'Try again in a bit.' })
    this.props.onError()
  }
  render() {
    return this.state.failed ? null : (this.props.children ?? null)
  }
}
