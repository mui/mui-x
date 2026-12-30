import { expect, describe, it } from 'vitest';
import { getFocusVisibleReach } from './index';

describe('getFocusVisibleReach', () => {
  it('adds numeric width and offset into one px length', () => {
    expect(getFocusVisibleReach({ outlineWidth: 2, outlineOffset: 1 })).to.equal('3px');
  });

  it('adds string lengths with max so the reach is never negative', () => {
    expect(getFocusVisibleReach({ outlineWidth: '0.125rem', outlineOffset: 2 })).to.equal(
      'max(0px, 0.125rem + 2px)',
    );
  });

  it('returns 0px when the ring is drawn inside the element', () => {
    expect(getFocusVisibleReach({ outlineWidth: 2, outlineOffset: -4 })).to.equal('0px');
  });
});
