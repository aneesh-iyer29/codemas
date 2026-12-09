import { Component, type ReactNode } from 'react'

/** If the 3D world can't start (no WebGL context, a lost GPU), show `fallback` instead of an empty page. */
export class WorldBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(error: unknown) {
    console.error('[codemas] the 3D world could not start', error)
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}
