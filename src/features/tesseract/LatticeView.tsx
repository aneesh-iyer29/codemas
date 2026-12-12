/**
 * The pocket's lattice (tesseract.md §5), drawn inside the pocket's group (pocket-local): the near tier (the
 * 3 × 3 × 3 rooms round the camera's cell, 3 instanced draws), the far tier (the block beyond, 2), home's own room (3),
 * the strings (1) and the thread home (1). latticeScene.ts builds and moves them; this mounts them, builds the atlas
 * (inside the entry's veil) and disposes it when the pocket unmounts.
 */
import { useLayoutEffect, useMemo } from 'react'
import { useThree } from '@react-three/fiber'
import { glowMaterial } from '../../world/sectors/scatter'
import { quality } from '../../lib/quality'
import { buildAtlas } from './books'
import { FAR, latticeGeometry } from './geometry'
import { O } from './lattice'
import { attachLattice, buildLattice, disposeLattice, latticeAttached, latticeMaterials, setLineResolution, setLatticeAtlas } from './latticeScene'

export function LatticeScene() {
  const gl = useThree((s) => s.gl)
  const size = useThree((s) => s.size)
  const atlas = useMemo(() => buildAtlas(gl.capabilities.getMaxAnisotropy()), [gl])
  const parts = useMemo(() => buildLattice(quality() === 'low' ? FAR.low : FAR.high), [])
  const geo = latticeGeometry()
  const M = latticeMaterials()

  useLayoutEffect(() => {
    setLatticeAtlas(atlas)
    return () => {
      setLatticeAtlas(null)
      atlas.dispose()
    }
  }, [atlas])

  useLayoutEffect(() => {
    attachLattice(parts)
    return () => {
      if (latticeAttached(parts)) attachLattice(null)
      disposeLattice(parts)
    }
  }, [parts])

  useLayoutEffect(() => setLineResolution(size.width, size.height), [size])

  return (
    <>
      <primitive object={parts.near} />
      <primitive object={parts.far} />
      <group name="tesseract-home-cell" position={[O.x, O.y, O.z]}>
        <mesh name="tesseract-home-walls" geometry={geo.homeWalls} material={M.walls} />
        <mesh name="tesseract-home" geometry={geo.homeSolid} material={M.solid} />
        <mesh name="tesseract-home~glow" geometry={geo.homeGlow} material={glowMaterial()} />
      </group>
      <primitive object={parts.thread} />
    </>
  )
}
