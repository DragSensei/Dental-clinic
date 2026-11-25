/**
 * Temporarily replaces `globalThis.fetch` for the duration of `fn` and restores it cleanly.
 */
export async function withMockFetch(mockFetch, fn) {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = mockFetch;
  try {
    return await fn();
  } finally {
    globalThis.fetch = originalFetch;
  }
}

/**
 * Temporarily sets `globalThis.window` for the duration of `fn` and restores prior state cleanly.
 */
export async function withMockWindow(mockWindow, fn) {
  const hadWindow = Object.prototype.hasOwnProperty.call(globalThis, "window");
  const originalWindow = globalThis.window;
  globalThis.window = mockWindow;
  try {
    return await fn();
  } finally {
    if (hadWindow) {
      globalThis.window = originalWindow;
    } else {
      delete globalThis.window;
    }
  }
}
