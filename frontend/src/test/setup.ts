import "@testing-library/jest-dom/vitest";

import { cleanup } from "@testing-library/react";

import { afterEach, vi } from "vitest";


// ==========================================
// TEST ENVIRONMENT CLEANUP
// ==========================================

afterEach(() => {

  // Remove rendered React components.
  cleanup();

  // Restore original timers.
  vi.useRealTimers();

  // Restore mocked browser globals.
  vi.unstubAllGlobals();

  // Prevent persisted data leaking between tests.
  window.localStorage.clear();

  window.sessionStorage.clear();

});
