/** Other skiers' skis and poles: one instanced draw, filled each frame round the camera (remoteGear.ts). */
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { useFeatureFrame } from '../../activity'
import { placeRemoteSkis, remoteSkisMesh } from './remoteGear'

export default function RemoteSkis() {
  const mesh = useMemo(() => remoteSkisMesh(), [])
  useEffect(
    () => () => {
      mesh.geometry.dispose()
      ;(mesh.material as THREE.Material).dispose()
      mesh.dispose()
    },
    [mesh],
  )
  useFeatureFrame((state) => placeRemoteSkis(mesh, state.camera.position.x, state.camera.position.z))
  return <primitive object={mesh} />
}
