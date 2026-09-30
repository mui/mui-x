import * as React from 'react';
import { vi, describe, it, expect } from 'vitest';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import { screen } from '@mui/internal-test-utils';
import { createPickerRenderer, getFieldInputRoot } from 'test/utils/pickers';

describe('<DatePicker /> - partiallyFilledDate validation', () => {
  const { render } = createPickerRenderer();

  it('should call onError with partiallyFilledDate when date is partially filled', async () => {
    const onError = vi.fn();
    const { user } = render(<DatePicker onError={onError} />);

    const month = screen.getByRole('spinbutton', { name: 'Month' });
    await user.click(month);
    await user.keyboard('01');

    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError.mock.lastCall?.[0]).to.equal('partiallyFilledDate');
  });

  it('should call onError with null when partially filled field is fully cleared', async () => {
    const onError = vi.fn();
    const { user } = render(<DatePicker onError={onError} />);

    const month = screen.getByRole('spinbutton', { name: 'Month' });
    await user.click(month);
    await user.keyboard('01');
    expect(onError.mock.lastCall?.[0]).to.equal('partiallyFilledDate');

    await user.click(month);
    await user.keyboard('{Control>}a{/Control}');
    await user.keyboard('{Delete}');

    expect(onError.mock.lastCall?.[0]).to.equal(null);
  });

  it('should return invalidDate error when all sections filled but date is invalid', async () => {
    const onError = vi.fn();
    const { user } = render(<DatePicker onError={onError} />);

    const month = screen.getByRole('spinbutton', { name: 'Month' });
    await user.click(month);
    await user.keyboard('02');

    const day = screen.getByRole('spinbutton', { name: 'Day' });
    await user.click(day);
    await user.keyboard('30');

    expect(onError.mock.lastCall?.[0]).to.equal('partiallyFilledDate');

    const year = screen.getByRole('spinbutton', { name: 'Year' });
    await user.click(year);
    await user.keyboard('2024');

    expect(onError.mock.lastCall?.[0]).not.to.equal('partiallyFilledDate');
    expect(onError.mock.lastCall?.[0]).to.equal('invalidDate');
  });

  it('should show field as invalid when partially filled', async () => {
    const { user } = render(<DatePicker />);

    const month = screen.getByRole('spinbutton', { name: 'Month' });
    await user.click(month);
    await user.keyboard('01');

    expect(getFieldInputRoot()).to.have.attribute('aria-invalid', 'true');
  });
});
