import { Component, type ReactNode } from 'react'
import { isChunkError, noteNewVersion } from '../lib/store'

/**
 * Keeps one broken part of the world (a sector, a POI, a feature) from taking the whole scene down: if it throws while
 * rendering, it's dropped and the error is logged with its name. A chunk that failed to load because a deploy replaced
 * it shows "A new version is ready" instead. `onError` hears about it either way (the feature registry ends the
 * feature's activity and says so once).
 */
export class Safe extends Component<{ name: string; children: ReactNode; onError?: (error: unknown) => void }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(error: unknown) {
    console.error(`[codemas] ${this.props.name} failed to render and was skipped:`, error)
    if (isChunkError(error)) noteNewVersion()
    this.props.onError?.(error)
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}
