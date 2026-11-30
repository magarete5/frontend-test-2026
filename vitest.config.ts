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
  },
})
