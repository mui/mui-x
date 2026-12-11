import { describe, expect, it } from 'vitest';
import { getArcRatios, getAvailableRadius } from './utils';

describe('gauge geometry', () => {
  it('includes the center and the intervening cardinal point in either sweep direction', () => {
    const bounds = getArcRatios(-45, 45);

    expect(bounds.minX).to.be.closeTo(-Math.SQRT1_2, 1e-12);
    expect(bounds.maxX).to.be.closeTo(Math.SQRT1_2, 1e-12);
    expect(bounds.minY).to.equal(-1);
    expect(bounds.maxY).to.equal(0);
    expect(bounds.cx).to.equal(0.5);
    expect(bounds.cy).to.equal(1);
    expect(getArcRatios(45, -45)).to.deep.equal(bounds);
  });

  it('ignores a near-zero extent when fitting an off-center gauge to its edges', () => {
    const bounds = { minX: -Number.EPSILON, maxX: 1, minY: -1, maxY: 0 };

    expect(getAvailableRadius(0, 90, 180, 120, bounds)).to.equal(90);
    expect(getAvailableRadius(0, 90, 180, 120, { ...bounds, minX: -0.00001 })).to.equal(0);
  });
});
