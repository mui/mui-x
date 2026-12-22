import { describe, it, expect } from 'vitest';
import formatErrorMessage from './formatErrorMessage';

describe('formatErrorMessage', () => {
  it('returns the message filled with its values in development', () => {
    expect(formatErrorMessage(12, 'pan', '$&', 'Gesture %s has value %s.')).toBe(
      'MUI X error #12: Gesture pan has value $&.',
    );
  });
});
