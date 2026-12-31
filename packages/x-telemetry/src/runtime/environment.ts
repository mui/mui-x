/**
 * The `isCI` flag from the postinstall script is missing when install scripts are blocked.
 * Only detects CI where `process.env` exists at runtime, or where the bundler inlines `CI`.
 */
export function isRuntimeCI(): boolean {
  try {
    return Boolean(process.env.CI) && process.env.CI !== 'false';
  } catch {
    return false;
  }
}

/** Playwright, Selenium, and other automation tools set `navigator.webdriver`. */
export function isAutomatedBrowser(): boolean | undefined {
  // eslint-disable-next-line n/no-unsupported-features/node-builtins
  return typeof window === 'undefined' ? undefined : window.navigator?.webdriver;
}
