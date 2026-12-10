/**
 * What the sled activity shares with its in-canvas scene each frame (SledScene.tsx): the drawn sled, the snow it
 * throws, the golden trail. Plain objects written by SledActivity, read by the scene; no allocation per frame.
 */
export const drawn = {
  on: false,
  /** the sled's centre on the snow (world) and its turn: yaw (player convention), pitch (nose up +), roll (right up +) */
  x: 0,
  y: 0,
  z: 0,
  yaw: 0,
  pitch: 0,
  roll: 0,
  v: 0,
  /** 0..1: snow thrown up at the runners (braking, carving hard) */
  spray: 0,
}

/** One burst of snow (a crash), fired when `n` changes. */
export const burst = { n: 0, x: 0, y: 0, z: 0 }

/** The easier run's golden trail along the safe line, from `s` for 60 m. */
export const trail = { on: false, s: 0 }
