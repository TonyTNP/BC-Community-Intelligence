import { defineConfig } from "vitest/config";

import react from "@vitejs/plugin-react";


export default defineConfig({

  plugins: [react()],

  test: {

    // ==========================================
    // TEST ENVIRONMENT
    // ==========================================

    // Simulate a browser environment.
    environment: "jsdom",

    // Initialize shared testing utilities.
    setupFiles: ["./src/test/setup.ts"],

    // Explicitly import testing functions.
    globals: false,


    // ==========================================
    // TEST DISCOVERY
    // ==========================================

    include: [
      "src/test/**/*.test.ts",
      "src/test/**/*.test.tsx",
    ],


    // ==========================================
    // TEST ISOLATION
    // ==========================================

    // Prevent mocks from leaking between tests.
    clearMocks: true,

    restoreMocks: true,


    // ==========================================
    // CODE COVERAGE
    // ==========================================

    coverage: {

      provider: "v8",

      // Generate human-readable and
      // machine-readable coverage reports.
      reporter: [
        "text",
        "html",
        "json",
        "json-summary",
      ],

      reportsDirectory: "./coverage",

      // Include frontend production code.
      include: [
        "src/**/*.{ts,tsx}",
      ],

      // Exclude test infrastructure,
      // declarations and application bootstrap.
      exclude: [
        "src/test/**",
        "src/types/**",
        "src/main.tsx",
        "src/**/*.d.ts",
      ],


      // ==========================================
      // AUTOMATED QUALITY GATES
      // ==========================================

      // Fail coverage validation if any global
      // metric falls below its required threshold.
      thresholds: {

        statements: 100,

        branches: 100,

        functions: 100,

        lines: 100,

      },

    },

  },

});