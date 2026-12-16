import { base64Decode } from '../encoding/base64';

/**
 * Parses the release date of a commercial package, in milliseconds since the Unix epoch.
 * Returns `NaN` when it can't be parsed.
 */
export function parseReleaseDate(releaseDate: string): number {
  // Hazard: packages released up to v9.19 inline a base64-encoded timestamp, and their caret range
  // on `@mui/x-license` resolves to this version. Dropping the base64 branch breaks them.
  const timestamp = /^\d+$/.test(releaseDate) ? releaseDate : base64Decode(releaseDate);
  return parseInt(timestamp, 10);
}
