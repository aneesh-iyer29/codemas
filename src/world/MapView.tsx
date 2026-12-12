import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import * as THREE from 'three'
import { POIS, SPAWN } from '../lib/config'
import { player, remotes } from '../lib/runtime'
import { useGame } from '../lib/store'
import { poiCenter } from './Pois'
import { warpTo } from './warp'

const MAX_REVEAL = 16

const frag = /* glsl */ `
uniform vec3 uReveal[${MAX_REVEAL}];
uniform int uCount;
uniform float uOpacity;
uniform float uTime;
varying vec2 vXZ;
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.0-2.0*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),u.x),u.y); }
void main() {
  float clear = 0.0;
  for (int i = 0; i < ${MAX_REVEAL}; i++) {
    if (i >= uCount) break;
    float d = distance(vXZ, uReveal[i].xy);
    clear = max(clear, 1.0 - smoothstep(uReveal[i].z * 0.6, uReveal[i].z, d));
  }
  float cloud = noise(vXZ * 0.022 + uTime * 0.02) * 0.6 + noise(vXZ * 0.06 - uTime * 0.03) * 0.4;
  vec3 col = mix(vec3(0.05, 0.08, 0.17), vec3(0.12, 0.16, 0.3), cloud);
  float a = (1.0 - clear) * (0.78 + 0.12 * cloud) * uOpacity;
  gl_FragColor = vec4(col, a);
}`

const vert = /* glsl */ `
varying vec2 vXZ;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vXZ = w.xz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`

/** Fog of war plus labels, drawn only in map view. Undiscovered POIs stay hidden under cloud as "???". */
export function MapView() {
  const mode = useGame((s) => s.mode)
  const visited = useGame((s) => s.visited)
  const questions = useGame((s) => s.questions)
  const finds = useGame((s) => s.finds)
  const matRef = useRef<THREE.ShaderMaterial>(null)
  const fogRef = useRef<THREE.Mesh>(null)
  const meRef = useRef<HTMLDivElement>(null)
  const meGroup = useRef<THREE.Group>(null)
  const centers = useMemo(() => POIS.map(poiCenter), [])
  const uniforms = useMemo(
    () => ({
      uReveal: { value: Array.from({ length: MAX_REVEAL }, () => new THREE.Vector3()) },
      uCount: { value: 0 },
      uOpacity: { value: 0 },
      uTime: { value: 0 },
    }),
    [],
  )

  useFrame((_, dt) => {
    // R3F may hand the material a copy of the uniforms object, so always write through the material itself
    const u = (matRef.current?.uniforms ?? uniforms) as typeof uniforms
    const target = mode === 'map' ? 1 : 0
    u.uOpacity.value += (target - u.uOpacity.value) * Math.min(1, dt * 4)
    u.uTime.value += dt
    const list: [number, number, number][] = [
      [0, 0, 110], // the tree clearing is always known
      [SPAWN.x, SPAWN.z - 10, 80],
      [player.pos.x, player.pos.z, 60], // wherever you're standing
    ]
    POIS.forEach((p, i) => {
      if (visited.includes(p.id)) list.push([centers[i].x, centers[i].z, p.id === 'rushmore' ? 100 : 80])
    })
    list.slice(0, MAX_REVEAL).forEach(([x, z, r], i) => u.uReveal.value[i].set(x, z, r))
    u.uCount.value = Math.min(list.length, MAX_REVEAL)
    if (fogRef.current) fogRef.current.visible = u.uOpacity.value > 0.002
    if (meGroup.current) meGroup.current.position.set(player.pos.x, 72, player.pos.z)
    if (meRef.current) meRef.current.style.transform = `rotate(${-player.yaw}rad)`
  })

  const show = mode === 'map'
  return (
    <group>
      <mesh ref={fogRef} name="fog-of-war" position={[0, 70, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={5} visible={false}>
        <planeGeometry args={[2400, 2400]} />
        <shaderMaterial ref={matRef} vertexShader={vert} fragmentShader={frag} uniforms={uniforms} transparent depthWrite={false} fog={false} />
      </mesh>
      {show && (
        <>
          {POIS.map((p, i) => {
            const known = visited.includes(p.id)
            const hasQ = questions.some((q) => q.hide.poi === p.id && finds.includes(q.day))
            return (
              <Html key={p.id} position={[centers[i].x, 72, centers[i].z]} center zIndexRange={[20, 10]}>
                {known ? (
                  <button
                    type="button"
                    className={`map-label map-warp lg lg-thick lg-capsule known ${hasQ ? 'has-q' : ''}`}
                    onClick={() => void warpTo(p.id)}
                    title={`Travel to ${p.name}`}
                  >
                    <span className="map-hour">{p.hour}</span>
                    {p.name}
                  </button>
                ) : (
                  <div className="map-label lg lg-thick lg-capsule unknown">
                    <span className="map-hour">{p.hour}</span>
                    ???
                  </div>
                )}
              </Html>
            )
          })}
          <Html position={[0, 72, 0]} center zIndexRange={[20, 10]}>
            <button type="button" className="map-label map-warp lg lg-thick lg-capsule tree" onClick={() => void warpTo('tree')} title="Travel to the tree">
              The Tree
            </button>
          </Html>
          <Html position={[SPAWN.x, 72, SPAWN.z + 6]} center zIndexRange={[20, 10]}>
            <button type="button" className="map-label map-warp lg lg-thick lg-capsule known below" onClick={() => void warpTo('spawn')} title="Travel to spawn">
              <span className="map-hour">6</span>Spawn
            </button>
          </Html>
          {[...remotes.values()].map((r) => (
            <Html key={r.state.id} position={[r.pos.x, 72, r.pos.z]} center zIndexRange={[25, 15]}>
              <div className="map-other" style={{ background: r.state.avatar.coat }} title={r.state.username} />
            </Html>
          ))}
          <group ref={meGroup}>
            <Html center zIndexRange={[30, 20]}>
              <div className="map-me" ref={meRef}>
                <svg viewBox="0 0 24 24" width="26" height="26">
                  <path d="M12 2 L20 21 L12 16 L4 21 Z" fill="#0a84ff" stroke="#fff" strokeWidth="2" strokeLinejoin="round" />
                </svg>
              </div>
            </Html>
          </group>
        </>
      )}
    </group>
  )
}
