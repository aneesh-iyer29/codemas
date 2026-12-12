/**
 * The pocket's scene, which the World host mounts while the pocket is shown: the lattice and the pushed books in the
 * POI's frame, POCKET_DROP below the library. Its first commit (after its children's, children first) tells the entry
 * that it can move the view there.
 */
import { useLayoutEffect } from 'react'
import { POCKET_DROP, POI, POI_YAW } from './constants'
import { LatticeScene } from './LatticeView'
import { Pushes } from './Pushes'
import { notePocketMounted } from './state'

export default function PocketScene() {
  useLayoutEffect(() => {
    notePocketMounted(true)
    return () => notePocketMounted(false)
  }, [])
  return (
    <group name="tesseract-pocket" position={[POI.x, POI.y - POCKET_DROP, POI.z]} rotation-y={POI_YAW}>
      <LatticeScene />
      <Pushes />
    </group>
  )
}
