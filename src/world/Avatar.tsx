import { forwardRef } from 'react'
import * as THREE from 'three'
import type { Avatar as AvatarLook } from '../lib/types'

/** A stylized bundled-up kid in a coat, scarf and hat. About 1.8 units tall, feet at y=0, facing -Z. */
export const AvatarModel = forwardRef<THREE.Group, { look: AvatarLook; legPhase?: number }>(function AvatarModel({ look, legPhase = 0 }, ref) {
  const swing = Math.sin(legPhase) * 0.5
  return (
    <group ref={ref}>
      {/* legs */}
      {[-1, 1].map((k) => (
        <group key={k} position={[k * 0.16, 0.62, 0]} rotation={[k * swing, 0, 0]}>
          <mesh position={[0, -0.3, 0]} castShadow>
            <capsuleGeometry args={[0.11, 0.42, 4, 10]} />
            <meshStandardMaterial color="#2a2f3d" roughness={0.8} />
          </mesh>
          <mesh position={[0, -0.6, -0.05]} castShadow>
            <boxGeometry args={[0.2, 0.14, 0.32]} />
            <meshStandardMaterial color="#3a2618" roughness={0.7} />
          </mesh>
        </group>
      ))}
      {/* puffy coat */}
      <mesh position={[0, 0.98, 0]} castShadow>
        <capsuleGeometry args={[0.3, 0.42, 6, 16]} />
        <meshStandardMaterial color={look.coat} roughness={0.65} />
      </mesh>
      {/* arms */}
      {[-1, 1].map((k) => (
        <group key={k} position={[k * 0.36, 1.18, 0]} rotation={[-k * swing * 0.8, 0, k * 0.18]}>
          <mesh position={[0, -0.25, 0]} castShadow>
            <capsuleGeometry args={[0.09, 0.36, 4, 10]} />
            <meshStandardMaterial color={look.coat} roughness={0.65} />
          </mesh>
          <mesh position={[0, -0.5, 0]}>
            <sphereGeometry args={[0.09, 10, 8]} />
            <meshStandardMaterial color={look.scarf} roughness={0.8} />
          </mesh>
        </group>
      ))}
      {/* scarf */}
      <mesh position={[0, 1.36, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <torusGeometry args={[0.2, 0.07, 8, 20]} />
        <meshStandardMaterial color={look.scarf} roughness={0.9} />
      </mesh>
      <mesh position={[0.12, 1.2, -0.2]} rotation={[0.3, 0, 0.15]}>
        <boxGeometry args={[0.12, 0.3, 0.05]} />
        <meshStandardMaterial color={look.scarf} roughness={0.9} />
      </mesh>
      {/* head */}
      <mesh position={[0, 1.58, 0]} castShadow>
        <sphereGeometry args={[0.22, 20, 16]} />
        <meshStandardMaterial color={look.skin} roughness={0.7} />
      </mesh>
      {[-1, 1].map((k) => (
        <mesh key={k} position={[k * 0.075, 1.6, -0.2]}>
          <sphereGeometry args={[0.025, 8, 6]} />
          <meshBasicMaterial color="#1a1a22" />
        </mesh>
      ))}
      <mesh position={[0, 1.54, -0.22]}>
        <sphereGeometry args={[0.035, 8, 6]} />
        <meshStandardMaterial color="#e08a7a" roughness={0.6} />
      </mesh>
      <Hat look={look} />
    </group>
  )
})

function Hat({ look }: { look: AvatarLook }) {
  if (look.hatStyle === 'santa')
    return (
      <group position={[0, 1.72, 0]}>
        <mesh position={[0, 0.16, 0.04]} rotation={[0.35, 0, 0]} castShadow>
          <coneGeometry args={[0.21, 0.42, 16]} />
          <meshStandardMaterial color={look.hat} roughness={0.7} />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.2, 0.05, 8, 20]} />
          <meshStandardMaterial color="#f6f2ea" roughness={1} />
        </mesh>
        <mesh position={[0, 0.3, 0.2]}>
          <sphereGeometry args={[0.06, 10, 8]} />
          <meshStandardMaterial color="#f6f2ea" roughness={1} />
        </mesh>
      </group>
    )
  if (look.hatStyle === 'earmuffs')
    return (
      <group position={[0, 1.6, 0]}>
        <mesh rotation={[0, Math.PI / 2, 0]}>
          <torusGeometry args={[0.24, 0.025, 6, 20, Math.PI]} />
          <meshStandardMaterial color="#2a2f3d" roughness={0.6} />
        </mesh>
        {[-1, 1].map((k) => (
          <mesh key={k} position={[k * 0.23, 0, 0]}>
            <sphereGeometry args={[0.09, 12, 10]} />
            <meshStandardMaterial color={look.hat} roughness={1} />
          </mesh>
        ))}
      </group>
    )
  return (
    <group position={[0, 1.68, 0]}>
      <mesh castShadow>
        <sphereGeometry args={[0.235, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color={look.hat} roughness={0.9} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.225, 0.045, 8, 20]} />
        <meshStandardMaterial color={look.hat} roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.25, 0]}>
        <sphereGeometry args={[0.07, 10, 8]} />
        <meshStandardMaterial color={look.scarf} roughness={1} />
      </mesh>
    </group>
  )
}
