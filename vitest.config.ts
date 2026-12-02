import viteReact from '@vitejs/plugin-react'
import tsconfigPaths from 'vite-tsconfig-paths'
import { defineConfig } from 'vitest/config'

// Tests use their own config instead of vite.config.ts. The TanStack Start
// plugin sets up separate server and client builds, which unit tests do not
// need and which makes Vitest load two copies of React in component tests.
export default defineConfig({
  plugins: [tsconfigPaths({ projects: ['./tsconfig.json'] }), viteReact()],
  test: {
    setupFiles: ['./vitest.setup.ts'],
    // Rollout dates are entered in local time and written in UTC. A fixed
    // zone that is not UTC makes those tests mean the same on every machine,
    // and lets them catch a conversion that is skipped.
    env: { TZ: 'America/New_York' },
  },
})
