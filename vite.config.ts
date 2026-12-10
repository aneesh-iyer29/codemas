import { execSync } from 'node:child_process'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// The server's folder and its git HEAD at start-up (read-only), so a headless check can tell which checkout it is
// looking at: `__codemas.build()`. A production build leaves the folder out.
const head = (() => {
  try {
    return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim() || 'unknown'
  } catch {
    return 'unknown'
  }
})()

// VITE_SCHEDULE_SHIFT_DAYS also picks the edition (EDITION in src/lib/config.ts), and config.ts reads a value it can't
// parse as 0: a typo would quietly turn the beta into a build of the real event, against the real event's schema. So
// it has to be unset, empty, or a whole number of days from -30 to 30.
function checkScheduleShift(mode: string) {
  const v = loadEnv(mode, process.cwd(), 'VITE_').VITE_SCHEDULE_SHIFT_DAYS?.trim()
  if (v && !(/^[-+]?\d+$/.test(v) && Math.abs(Number(v)) <= 30)) {
    throw new Error('VITE_SCHEDULE_SHIFT_DAYS must be unset or a whole number of days from -30 to 30')
  }
}

// https://vite.dev/config/
export default defineConfig(({ command, mode }) => {
  checkScheduleShift(mode)
  return {
    plugins: [react()],
    define: {
      __CODEMAS_ROOT__: JSON.stringify(command === 'serve' ? process.cwd() : ''),
      __CODEMAS_HEAD__: JSON.stringify(head),
    },
  }
})
