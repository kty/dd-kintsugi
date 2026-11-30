// Deliberately not extending vite.config.ts: no `@/` alias, so the tests load
// the package entry the way another project would.
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { include: ['test/**/*.test.ts'], environment: 'node' },
});
