/**
 * Generates the release timestamp, in the format that `code-infra build` inlines for
 * `process.env.MUI_RELEASE_DATE`: the milliseconds since the Unix epoch at local midnight.
 * Used by next.config.ts, the Vite configs and the bundle size checker, which don't go
 * through `code-infra build`.
 */
export default function generateReleaseInfo(releaseDate) {
  const date = releaseDate ?? new Date(new Date().setHours(0, 0, 0, 0));
  return String(date.getTime());
}
