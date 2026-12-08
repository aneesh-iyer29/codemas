import { execSync } from 'node:child_process'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// The server's folder and its git HEAD at start-up (read-only), so a headless check can tell which checkout it is
// looking at: `__codemas.build()`. A production build leaves the folder out.
const head = (() => {
  try {
    return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim() || 'unknown'
  } catch {
    return 'unknown'
  }
})()

// https://vite.dev/config/
export default defineConfig(({ command }) => ({
  plugins: [react()],
  define: {
    __CODEMAS_ROOT__: JSON.stringify(command === 'serve' ? process.cwd() : ''),
    __CODEMAS_HEAD__: JSON.stringify(head),
  },
}))
