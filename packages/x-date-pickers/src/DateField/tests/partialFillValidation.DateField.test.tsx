import { DateField } from '@mui/x-date-pickers/DateField';
import { getFieldInputRoot } from 'test/utils/pickers';
import { describeAdapters } from 'test/utils/pickers/describeAdapters';
import { it, expect, vi } from 'vitest';

describeAdapters('DateField - partiallyFilledDate validation', DateField, ({ renderWithProps }) => {
  it('should call onError with partiallyFilledDate when date is partially filled', async () => {
    const onError = vi.fn();
    const view = renderWithProps({
      onError,
    });

    await view.selectSection('month');
    await view.user.keyboard('01');

    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError.mock.lastCall?.[0]).to.equal('partiallyFilledDate');
  });

  it('should call onError with null when partially filled field is fully cleared', async () => {
    const onError = vi.fn();
    const view = renderWithProps({
      onError,
    });

    await view.selectSection('month');
    await view.user.keyboard('01');
    expect(onError.mock.lastCall?.[0]).to.equal('partiallyFilledDate');

    await view.selectSection('month');
    await view.user.keyboard('{Control>}a{/Control}');
    await view.user.keyboard('{Delete}');

    expect(onError.mock.lastCall?.[0]).to.equal(null);
  });
  it('should return invalidDate error when all sections filled but date is invalid', async () => {
    const onError = vi.fn();
    const view = renderWithProps({
      onError,
    });

    await view.selectSection('month');
    await view.user.keyboard('02');
    await view.selectSection('day');
    await view.user.keyboard('30');

    expect(onError.mock.lastCall?.[0]).to.equal('partiallyFilledDate');

    await view.selectSection('year');
    await view.user.keyboard('2024');

    expect(onError.mock.lastCall?.[0]).not.to.equal('partiallyFilledDate');
    expect(onError.mock.lastCall?.[0]).to.equal('invalidDate');
  });

  it('should show field as invalid when partially filled', async () => {
    const view = renderWithProps({});

    await view.selectSection('month');
    await view.user.keyboard('01');

    expect(getFieldInputRoot()).to.have.attribute('aria-invalid', 'true');
  });
});
