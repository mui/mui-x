import { afterEach, describe, expect, it, vi } from 'vitest';
import { generateUniqueId } from './generateUniqueId';

const uuidPattern = /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/;

describe('generateUniqueId', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('should return a different UUID each time', () => {
    const ids = Array.from({ length: 1000 }, generateUniqueId);
    expect(new Set(ids).size).to.equal(1000);
    ids.forEach((id) => expect(id).to.match(uuidPattern));
  });

  [
    { name: 'there is no `crypto` global', value: undefined },
    { name: '`crypto` has no `getRandomValues`', value: {} },
  ].forEach(({ name, value }) => {
    it(`should return a different UUID each time when ${name}`, () => {
      vi.stubGlobal('crypto', value);

      const first = generateUniqueId();
      const second = generateUniqueId();

      expect(first).to.match(uuidPattern);
      expect(second).to.match(uuidPattern);
      expect(first).not.to.equal(second);
    });
  });
});
