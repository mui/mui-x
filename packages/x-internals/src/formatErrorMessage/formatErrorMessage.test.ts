import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import formatErrorMessage from './index';

describe('formatErrorMessage', () => {
  let env: string | undefined;

  beforeEach(() => {
    env = process.env.NODE_ENV;
  });

  afterEach(() => {
    process.env.NODE_ENV = env;
  });

  it('returns the message filled with its values in development', () => {
    process.env.NODE_ENV = 'development';
    expect(formatErrorMessage(12, 'foo', '$&', 'Field %s has value %s.')).to.equal(
      'MUI X error #12: Field foo has value $&.',
    );
  });

  it('returns a message without values as is in development', () => {
    process.env.NODE_ENV = 'development';
    expect(formatErrorMessage(12, 'Something failed.')).to.equal(
      'MUI X error #12: Something failed.',
    );
  });

  it('links to the error page with the values in production', () => {
    process.env.NODE_ENV = 'production';
    expect(formatErrorMessage(12, 'foo', 'bar')).to.equal(
      'MUI X error #12; visit https://mui.com/x/production-error?code=12&args%5B%5D=foo&args%5B%5D=bar for the full message.',
    );
  });
});
