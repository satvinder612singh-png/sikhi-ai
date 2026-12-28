import path from "node:path";
import { defineConfig } from "vitest/config";

/**
 * Regression tests for the Lane A security hotfix.
 *  - `npm test`            → fast unit + route tests (mocked Firebase, synthetic data only)
 *  - `npm run test:rules`  → Firestore rules tests; need the Firebase emulator
 *    (run through `firebase emulators:exec`, see package.json)
 */
export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname), "server-only": path.resolve(__dirname, "node_modules/next/dist/compiled/server-only/empty.js") } },
  // tsconfig keeps jsx:"preserve" for Next.js; tests must compile JSX themselves.
  oxc: { jsx: { runtime: "automatic" } },
  test: {
    environment: "node",
    include: ["tests/security/**/*.test.ts", "tests/cms/**/*.test.ts"],
    exclude: ["tests/security/rules/**"],
    testTimeout: 20_000,
    restoreMocks: false,
  },
});
