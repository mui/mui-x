import { it, expect } from 'vitest';
import type { DescribeJalaliAdapterTestSuite } from './describeJalaliAdapter.types';

export const testLocalization: DescribeJalaliAdapterTestSuite = ({ adapter }) => {
  it('Method: formatNumber', () => {
    // The digits follow the date library configuration, so they match the formatted dates.
    const date = adapter.date('2020-02-01T23:44:00.000Z')!;
    expect(adapter.formatNumber('12')).to.equal(adapter.format(date, 'dayOfMonth'));
  });

  it('Method: getCurrentLocaleCode', () => {
    // Returns the default locale
    expect(adapter.getCurrentLocaleCode()).to.match(/fa/);
  });
};
