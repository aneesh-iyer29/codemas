/**
 * Every number that shapes how skiing feels (ski.md §3.13, retuned for "no ride slower than walking": build-ski
 * change 16). Distances are metres, speeds m/s, angles radians. scripts/ski-sim.mjs prints what they produce.
 */
const DEG = Math.PI / 180

export const SKI = {
  /** gravity in ski mode (walking keeps 26) */
  g: 11,
  substep: 1 / 120,
  maxSubsteps: 4,
  hardMax: 30,
  drag: { upright: 0.0035, tuck: 0.0016, powder: 0.004 },
  /** the speed governor: capK·(v − cap)² above a zone's cap; a lower cap is approached at capDrop m/s per second */
  capK: 1.5,
  capDrop: 4,
  tuckCapBonus: 1.5,
  /** W tucks at this speed or more (poles below it) */
  tuckAbove: 4.5,
  steer: { rate: 2.6, falloff: 9, tuck: 0.65, wobble: 0.4, air: 3.2 },
  carve: { eta: 0.9, beta0: 12 * DEG, beta1: 45 * DEG },
  brake: { ploughMu: 0.22, skidDecel: 5.5, skidAbove: 7, holdMu: 0.35 },
  push: { accel: 2.2, below: 4.5, maxSlope: 8 * DEG },
  pop: { up: 2.6, cooldown: 0.6 },
  land: { rough: 6.5, crash: 10, crouchMul: 1.3, slip: 55 * DEG, slipAbove: 6, loss: 0.015, roughKeep: 0.8, wobble: 0.4 },
  hit: { slide: 4, crash: 7, bumpKeep: 0.6, wobble: 0.5, radius: 0.4, hip: 0.9 },
  tumble: { time: 1.4, mu: 0.6 },
  takeoffGap: 0.04,
  /** more than this up in one substep is a wall (a kicker's side too low for the hip cast), not snow to ride up onto */
  step: 0.3,
  crestAbove: 6,
  /** lane assist on Glide home, the ski-through and the clearing approach (down to r1) */
  laneAssist: { yawRate: 0.9, centre: 0.5, idle: 0.4, r1: 85 },
  /** the virtual grade that carries skiers along the flat way home (fallback B: the pad stays at 0 m) */
  glide: 3.0 * DEG,
  /** the same on Ridge Road (it falls 2° along the top, which alone would leave skiers below walking pace) */
  roadGlide: 5.0 * DEG,
  /** extra pull along the fall line on the steep runs, where 30 m of mountain can't reach the target speeds */
  pull: { green: 1, blue: 1.6, black: 2.3 },
  /** moguls: extra snow friction standing up, and crouched (the legs soak them up) */
  mogulMu: { upright: 0.05, crouched: 0.012 },
  /** the stop zone in the clearing: μ ramps from mu0 at r1 to mu1 at r0 */
  clearing: { r: 104, mu0: 0.01, mu1: 0.55, r0: 54, r1: 100, cap: 19, stopIdle: 1.2, stopSpeed: 0.3 },
} as const

/** The chairlift (ski.md §3.10). */
export const LIFT_RIDE = { rope: 5, station: 1, ramp: 8, count: 32, skipAfter: 2, barUpLead: 4, unloadSpeed: 2.5 } as const
