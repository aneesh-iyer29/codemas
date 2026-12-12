/**
 * The pushed books (pushScene.ts), mounted inside the pocket's group: built when the pocket mounts, posed each frame by
 * the float module, disposed when it unmounts.
 */
import { useLayoutEffect, useMemo } from 'react'
import { attachPushes, buildPushParts, disposePushParts } from './pushScene'

export function Pushes() {
  const parts = useMemo(() => buildPushParts(), [])
  useLayoutEffect(() => {
    attachPushes(parts)
    return () => {
      attachPushes(null)
      disposePushParts(parts)
    }
  }, [parts])
  return (
    <>
      <primitive object={parts.books} />
      <primitive object={parts.pages} />
      <primitive object={parts.holes} />
      <primitive object={parts.motes} />
      <primitive object={parts.rim} />
    </>
  )
}
