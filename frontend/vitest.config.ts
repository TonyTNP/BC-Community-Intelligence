import { defineConfig } from "vitest/config";

import react from "@vitejs/plugin-react";


export default defineConfig({

  plugins: [react()],

  test: {

    // Simulate a browser environment.
    environment: "jsdom",

    // Initialize shared testing utilities.
    setupFiles: ["./src/test/setup.ts"],

    // Explicitly import testing functions.
    globals: false,

    // Discover our frontend test files.
    include: [
      "src/test/**/*.test.ts",
      "src/test/**/*.test.tsx",
    ],

    // Prevent mocks from leaking between tests.
    clearMocks: true,

    restoreMocks: true,

    // Code coverage configuration.
    coverage: {

      provider: "v8",

      reporter: [
        "text",
        "html",
        "json-summary",
      ],

      reportsDirectory: "./coverage",

      include: [
        "src/**/*.{ts,tsx}",
      ],

      exclude: [
        "src/test/**",
        "src/types/**",
        "src/main.tsx",
        "src/**/*.d.ts",
      ],

    },

  },

});
