import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/**/*.test.ts'],
    // No Supabase env in tests, whatever the shell or web/.env holds: the sign-in template's
    // defaults would otherwise reach the real service (test/auth.test.ts checks; TR-udebt-2).
    env: { VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '' },
    coverage: {
      provider: 'v8',
      reporter: ['text'],
      include: ['src/**/*.ts', 'netlify/**/*.ts'],
      // main.ts only mounts the app; the UI is tested under jsdom in test/.
      exclude: ['src/main.ts'],
      thresholds: { statements: 85, branches: 85, functions: 85, lines: 85 },
    },
  },
});
