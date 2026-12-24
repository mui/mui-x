import { describe, expect, it } from 'vitest';
import { generateUniqueId } from './generateUniqueId';

describe('generateUniqueId', () => {
  it('should return a different UUID each time', () => {
    const ids = Array.from({ length: 1000 }, generateUniqueId);
    expect(new Set(ids).size).to.equal(1000);
    ids.forEach((id) =>
      expect(id).to.match(/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/),
    );
  });
});
