import { describe, expect, it } from 'vitest';
import { rebaseModel } from '../data-source/pendingWrites';

describe('rebaseModel', () => {
  it('should keep the changes of both sides, and the removal of a property', () => {
    const before = { id: 'a', title: 'old', color: 'red', note: 'old' };
    const update = { id: 'a', before, after: { id: 'a', title: 'mine', note: 'old' } as any };
    expect(rebaseModel({ ...before, note: 'theirs' }, update)).to.deep.equal({
      id: 'a',
      title: 'mine',
      note: 'theirs',
    });
  });
});
