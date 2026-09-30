import { TimeField } from '@mui/x-date-pickers/TimeField';
import { getFieldInputRoot } from 'test/utils/pickers';
import { describeAdapters } from 'test/utils/pickers/describeAdapters';
import { vi, it, expect } from 'vitest';

describeAdapters('TimeField - partiallyFilledDate validation', TimeField, ({ renderWithProps }) => {
  it('should call onError with partiallyFilledDate when date is partially filled', async () => {
    const onError = vi.fn();
    const view = renderWithProps({
      onError,
    });

    await view.selectSection('hours');
    await view.user.keyboard('10');

    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError.mock.lastCall?.[0]).to.equal('partiallyFilledDate');
  });

  it('should call onError with null when partially filled field is fully cleared', async () => {
    const onError = vi.fn();
    const view = renderWithProps({
      onError,
    });

    await view.selectSection('hours');
    await view.user.keyboard('10');
    expect(onError.mock.lastCall?.[0]).to.equal('partiallyFilledDate');

    await view.selectSection('hours');
    await view.user.keyboard('{Control>}a{/Control}');
    await view.user.keyboard('{Delete}');

    expect(onError.mock.lastCall?.[0]).to.equal(null);
  });
  it('should return null error when all sections filled', async () => {
    const onError = vi.fn();
    const view = renderWithProps({
      onError,
    });

    await view.selectSection('hours');
    await view.user.keyboard('10');
    await view.selectSection('minutes');
    await view.user.keyboard('10');

    expect(onError.mock.lastCall?.[0]).to.equal('partiallyFilledDate');

    await view.selectSection('meridiem');
    await view.user.keyboard('AM');

    expect(onError.mock.lastCall?.[0]).not.to.equal('partiallyFilledDate');
    expect(onError.mock.lastCall?.[0]).to.equal(null);
  });

  it('should show field as invalid when partially filled', async () => {
    const view = renderWithProps({});

    await view.selectSection('hours');
    await view.user.keyboard('10');

    expect(getFieldInputRoot()).to.have.attribute('aria-invalid', 'true');
  });
});
