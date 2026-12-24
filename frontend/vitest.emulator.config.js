// Runs the real data layer against the real rules and functions, in the emulators.
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests-emulator/**/*.test.js"],
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 30_000,
    env: {
      VITE_USE_EMULATORS: "true",
      VITE_FIREBASE_API_KEY: "demo",
      VITE_FIREBASE_AUTH_DOMAIN: "demo-hosteliq.firebaseapp.com",
      VITE_FIREBASE_PROJECT_ID: "demo-hosteliq",
      VITE_FIREBASE_APP_ID: "demo",
    },
  },
});
