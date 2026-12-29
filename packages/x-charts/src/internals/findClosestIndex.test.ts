import { describe, it, expect } from 'vitest';
import { findClosestIndex } from './findClosestIndex';

describe('findClosestIndex', () => {
  it('should return -1 for empty data', () => {
    expect(findClosestIndex([], 3)).to.equal(-1);
  });

  it('should find the closest index in ascending data', () => {
    const data = [1, 2, 3, 4, 5];

    expect(findClosestIndex(data, 0)).to.equal(0);
    expect(findClosestIndex(data, 3.2)).to.equal(2);
    expect(findClosestIndex(data, 3.8)).to.equal(3);
    expect(findClosestIndex(data, 10)).to.equal(4);
  });

  it('should pick the larger value when two values are at the same distance', () => {
    expect(findClosestIndex([1, 2, 3], 2.5)).to.equal(2);
    expect(findClosestIndex([3, 2, 1], 2.5)).to.equal(0);
  });

  it('should find the closest index in descending data', () => {
    const data = [5, 4, 3, 2, 1];

    expect(findClosestIndex(data, 10)).to.equal(0);
    expect(findClosestIndex(data, 3.2)).to.equal(2);
    expect(findClosestIndex(data, 1.1)).to.equal(4);
    expect(findClosestIndex(data, 0)).to.equal(4);
  });

  it('should find the closest index in descending dates', () => {
    const data = [new Date(2024, 2, 1), new Date(2024, 1, 1), new Date(2024, 0, 1)];

    expect(findClosestIndex(data, new Date(2024, 0, 3).getTime())).to.equal(2);
    expect(findClosestIndex(data, new Date(2024, 1, 3).getTime())).to.equal(1);
  });
});
