import { describe, it, expect } from 'vitest';
import { ar, arSD } from '@mui/x-scheduler/locales';

describe('ar', () => {
  it('should have the same translations as the deprecated arSD', () => {
    expect(arSD).to.equal(ar);
  });
});
