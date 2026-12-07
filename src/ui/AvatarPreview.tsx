import { useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { AvatarModel } from '../world/Avatar'
import type { Avatar } from '../lib/types'

function Spinner({ look }: { look: Avatar }) {
  const ref = useRef<THREE.Group>(null)
  useFrame((_, dt) => {
    ref.current!.rotation.y += dt * 0.6
  })
  return (
    <group ref={ref} position={[0, -0.95, 0]} rotation={[0, Math.PI, 0]}>
      <AvatarModel look={look} />
    </group>
  )
}

/** Small turntable preview of the avatar for the profile screens. */
export function AvatarPreview({ look }: { look: Avatar }) {
  return (
    <div className="avatar-preview">
      <Canvas camera={{ position: [0, 0.05, 4.2], fov: 32 }} dpr={[1, 2]}>
        <ambientLight intensity={0.6} />
        <directionalLight position={[2, 3, 3]} intensity={2.2} color="#fff1dc" />
        <directionalLight position={[-3, 1, -2]} intensity={1.2} color="#8fb0ff" />
        <Spinner look={look} />
      </Canvas>
    </div>
  )
}
