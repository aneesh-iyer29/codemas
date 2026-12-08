import { useEffect, useRef } from 'react'
import { createEffectComponent } from '@react-three/postprocessing'
import { BlendFunction, Effect } from 'postprocessing'
import { Uniform } from 'three'

/**
 * The world's colour grade (FEATURES.md §2.10), in the composer where `<HueSaturation saturation={0.14}/>` was.
 *
 * - `grade` 1 is today's look (HueSaturation 0.14), 0 is grey, and up to 1.5 boosts past today (the sled's arrival
 *   flood). It scales the chroma multiplier HueSaturation applies.
 * - `keepRed` 0..1 holds red pixels at today's saturation however grey the rest goes.
 *
 * Neutral (1, 0) runs HueSaturation's own arithmetic, so the picture is pixel-identical to it. The env stack sets
 * the values (`envStep` in EnvDriver.tsx); this file has no per-frame work.
 */
const frag = /* glsl */ `
uniform float saturation;
uniform float grade;
uniform float keepRed;
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec3 color = inputColor.rgb;
  float average = (color.r + color.g + color.b) / 3.0;
  vec3 diff = average - color;
  if (grade == 1.0 && keepRed == 0.0) {
    // neutral: HueSaturationEffect(saturation) at hue 0, operation for operation
    color += diff * (1.0 - 1.0 / (1.001 - saturation));
  } else {
    float today = 1.0 / (1.001 - saturation);
    float m = grade * today;
    float red = smoothstep(0.25, 0.6, (color.r - max(color.g, color.b)) / max(color.r, 1e-4));
    m = mix(m, max(m, today), red * keepRed);
    color = average - diff * m;
  }
  outputColor = vec4(min(color, 1.0), inputColor.a);
}`

/** Today's HueSaturation value, which `grade` 1 reproduces. */
const TODAY = 0.14

export class GradeEffectImpl extends Effect {
  constructor() {
    super('GradeEffect', frag, {
      blendFunction: BlendFunction.SRC,
      uniforms: new Map<string, Uniform>([
        ['saturation', new Uniform(TODAY)],
        ['grade', new Uniform(1)],
        ['keepRed', new Uniform(0)],
      ]),
    })
  }
  /** Sets the grade (1 today, 0 grey, ≤ 1.5 boost) and the red hold (0..1). Cheap: two uniform writes. */
  set(grade: number, keepRed: number) {
    this.uniforms.get('grade')!.value = grade
    this.uniforms.get('keepRed')!.value = keepRed
  }
}

const Grade = createEffectComponent(GradeEffectImpl)
let bound: GradeEffectImpl | null = null
let want = { grade: 1, keepRed: 0 }

/** @internal envStep: the resolved grade. Applied now if the composer is mounted, else when it mounts. */
export function setGrade(grade: number, keepRed: number) {
  if (want.grade === grade && want.keepRed === keepRed) return
  want = { grade, keepRed }
  bound?.set(grade, keepRed)
}

/** The grade pass. Mount it where HueSaturation was (after Bloom, before Vignette and ToneMapping). */
export function GradeEffect() {
  const ref = useRef<GradeEffectImpl>(null)
  useEffect(() => {
    const e = ref.current
    if (!e) return
    bound = e
    e.set(want.grade, want.keepRed)
    return () => {
      if (bound === e) bound = null
    }
  }, [])
  return <Grade ref={ref} />
}
