import { describe, it, expect } from 'vitest';
import { parseReleaseDate } from './releaseDate';

describe('License: parseReleaseDate', () => {
  it('reads the timestamp that the build inlines', () => {
    expect(parseReleaseDate('1596319200000')).to.equal(1596319200000);
  });

  it('reads the base64 timestamp of packages released up to v9.19', () => {
    expect(parseReleaseDate('MTU5NjMxOTIwMDAwMA==')).to.equal(1596319200000);
  });

  it('returns NaN when there is no timestamp to read', () => {
    expect(parseReleaseDate('__RELEASE_INFO__')).toBeNaN();
    expect(parseReleaseDate('')).toBeNaN();
  });
});
