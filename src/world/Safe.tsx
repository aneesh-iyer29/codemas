import { Component, type ReactNode } from 'react'

/**
 * Keeps one broken part of the world (a sector, a POI) from taking the whole scene down: if it throws while
 * rendering, it's dropped and the error is logged with its name.
 */
export class Safe extends Component<{ name: string; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(error: unknown) {
    console.error(`[codemas] ${this.props.name} failed to render and was skipped:`, error)
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}
