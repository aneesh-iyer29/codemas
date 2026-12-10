/**
 * Other skiers' skis (build-ski change 14): one instanced draw for everyone, two red boxes per remote skier. They sit
 * on the snow frame under each avatar (its root less the stance height, so they rise with a jump), point the way the
 * skier faces and roll onto their edges with the lean, like the local rig's (SkiRig.tsx). A remote whose anchor is
 * hidden gets none. No shadow (the rig's own skis cast one; these are small and many).
 */
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { forEachRemote, remoteAnchor, useFeatureFrame } from '../../activity'
import { sampleSurface, type SurfaceSample } from './surface'

/** As SkiRig's: the skis ride 7.5 cm over the snow (the groomed decal is 5 cm up), the avatar's root 0.17 m over it. */
const SKI_LIFT = 0.075
const SNOW_TO_ROOT = SKI_LIFT + 0.0175 + 0.03 + 0.05
const SKI_LEN = 1.7
/** Remote skiers drawn at once (the rest go without until one leaves). */
const MAX = 24

const _m = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _s = new THREE.Vector3(0.095, 0.035, SKI_LEN)
const _p = new THREE.Vector3()
const _f = new THREE.Vector3()
const _r = new THREE.Vector3()
const _u = new THREE.Vector3()
const _a = new THREE.Vector3()
const _b = new THREE.Vector3()
const _n = new THREE.Vector3()
const _basis = new THREE.Matrix4()
const snow: SurfaceSample = { h: 0, nx: 0, ny: 1, nz: 0 }

export default function RemoteSkis() {
  const mesh = useMemo(() => {
    const m = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: '#d8323f', roughness: 0.55, metalness: 0.05 }), MAX * 2)
    m.name = 'ski-remote'
    m.count = 0
    m.visible = false
    m.frustumCulled = false
    return m
  }, [])
  useEffect(
    () => () => {
      mesh.geometry.dispose()
      ;(mesh.material as THREE.Material).dispose()
      mesh.dispose()
    },
    [mesh],
  )

  useFeatureFrame(() => {
    let n = 0
    forEachRemote((id, pose, r) => {
      if (n >= MAX * 2 || r.state.act?.k !== 'ski') return
      const a = remoteAnchor(id)
      if (a && !a.visible) return
      const x = pose.pos.x, z = pose.pos.z
      const base = pose.pos.y - 1.6 - SNOW_TO_ROOT
      // the snow's tilt under the skis when they're on it, level in the air
      sampleSurface(x, z, snow)
      if (Math.abs(base - snow.h) < 0.35) _u.set(snow.nx, snow.ny, snow.nz).normalize()
      else _u.set(0, 1, 0)
      _f.set(-Math.sin(pose.yaw), 0, -Math.cos(pose.yaw))
      _f.addScaledVector(_u, -_f.dot(_u)).normalize()
      _r.crossVectors(_f, _u).normalize()
      _a.copy(_u).applyAxisAngle(_f, -pose.lean * 0.35)
      _b.crossVectors(_f, _a).normalize()
      _basis.makeBasis(_b, _a, _n.copy(_f).negate())
      _q.setFromRotationMatrix(_basis)
      for (let k = 0; k < 2; k++) {
        _p.set(x, base, z).addScaledVector(_r, (k ? 1 : -1) * 0.13).addScaledVector(_u, SKI_LIFT)
        mesh.setMatrixAt(n++, _m.compose(_p, _q, _s))
      }
    })
    mesh.count = n
    mesh.visible = n > 0
    if (n > 0) mesh.instanceMatrix.needsUpdate = true
  })

  return <primitive object={mesh} />
}
