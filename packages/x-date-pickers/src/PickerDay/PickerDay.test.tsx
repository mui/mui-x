import * as React from 'react';
import { act, screen, waitFor } from '@mui/internal-test-utils';
import ButtonBase, { buttonBaseClasses } from '@mui/material/ButtonBase';
import { createTheme, styled, ThemeProvider } from '@mui/material/styles';
import type { Theme } from '@mui/material/styles';
import { PickerDay, pickerDayClasses as classes } from '@mui/x-date-pickers/PickerDay';
import type { PickerDayProps } from '@mui/x-date-pickers/PickerDay';
import { adapterToUse, createPickerRenderer } from 'test/utils/pickers';
import { describeConformance } from 'test/utils/describeConformance';
import { isJSDOM } from 'test/utils/skipIf';
import { vi, afterEach, describe, it, expect } from 'vitest';
import type { userEvent as BrowserUserEvent } from 'vitest/browser';

describe('<PickerDay />', () => {
  const { render } = createPickerRenderer();

  describeConformance(
    <PickerDay
      day={adapterToUse.date()}
      outsideCurrentMonth={false}
      isFirstVisibleCell={false}
      isLastVisibleCell={false}
      selected
      onDaySelect={() => {}}
    />,
    () => ({
      classes,
      inheritComponent: ButtonBase,
      render,
      muiName: 'MuiPickerDay',
      refInstanceof: window.HTMLButtonElement,
      testVariantProps: { variant: 'variant' },
      skip: ['componentProp'],
    }),
  );

  it('selects the date on click, Enter and Space', async () => {
    const handleDaySelect = vi.fn();
    const day = adapterToUse.date();
    const { user } = render(
      <PickerDay
        day={day}
        outsideCurrentMonth={false}
        isFirstVisibleCell={false}
        isLastVisibleCell={false}
        onDaySelect={handleDaySelect}
      />,
    );
    const targetDay = screen.getByRole('button', { name: adapterToUse.format(day, 'dayOfMonth') });

    // A native button implies Enter and Space keydown behavior
    // These keydown events only trigger click behavior if they're trusted (programmatically dispatched events aren't trusted).
    // If this breaks, make sure to add tests for
    // - fireEvent.keyDown(targetDay, { key: 'Enter' })
    // - fireEvent.keyUp(targetDay, { key: 'Space' })
    expect(targetDay.tagName).to.equal('BUTTON');

    await user.click(targetDay);

    expect(handleDaySelect.mock.calls.length).to.equal(1);
    expect(handleDaySelect.mock.calls[0][0]).toEqualDateTime(day);
  });

  it('renders the day of the month by default', () => {
    render(
      <PickerDay
        day={adapterToUse.date('2020-02-02T02:02:02.000')}
        onDaySelect={() => {}}
        outsideCurrentMonth={false}
        isFirstVisibleCell={false}
        isLastVisibleCell={false}
      />,
    );

    const day = screen.getByRole('button');
    expect(day).to.have.text('2');
    expect(day).toHaveAccessibleName('2');
  });

  it('should keep the role and the column index a filler cell received', () => {
    const { container } = render(
      <PickerDay
        day={adapterToUse.date('2018-02-01')}
        onDaySelect={() => {}}
        outsideCurrentMonth
        role="gridcell"
        aria-colindex={5}
        isFirstVisibleCell={false}
        isLastVisibleCell={false}
      />,
    );

    expect(container.firstChild).to.have.class(classes.fillerCell);
    expect(container.firstChild).to.have.attribute('role', 'gridcell');
    expect(container.firstChild).to.have.attribute('aria-colindex', '5');
  });

  it('should render children instead of the day of the month when children prop is present', () => {
    render(
      <PickerDay
        day={adapterToUse.date('2020-02-02T02:02:02.000')}
        outsideCurrentMonth={false}
        isFirstVisibleCell={false}
        isLastVisibleCell={false}
        onDaySelect={() => {}}
      >
        2 (free)
      </PickerDay>,
    );

    const day = screen.getByRole('button');
    expect(day).to.have.text('2 (free)');
    expect(day).toHaveAccessibleName('2 (free)');
  });

  it('should use the disabled text color for a disabled day outside the current month', () => {
    const theme = createTheme({
      palette: { text: { disabled: 'rgb(1, 2, 3)', secondary: 'rgb(4, 5, 6)' } },
    });

    render(
      <ThemeProvider theme={theme}>
        <PickerDay
          day={adapterToUse.date('2020-02-02')}
          onDaySelect={() => {}}
          outsideCurrentMonth
          showDaysOutsideCurrentMonth
          isFirstVisibleCell={false}
          isLastVisibleCell={false}
          disabled
        />
      </ThemeProvider>,
    );

    expect(screen.getByRole('button')).to.have.style('color', 'rgb(1, 2, 3)');
  });

  describe('theme.focusVisible', () => {
    const renderDay = (theme: Theme, props: Partial<PickerDayProps> = {}) =>
      render(
        <ThemeProvider theme={theme}>
          <PickerDay
            day={adapterToUse.date('2020-02-02')}
            outsideCurrentMonth={false}
            isFirstVisibleCell={false}
            isLastVisibleCell={false}
            onDaySelect={() => {}}
            tabIndex={0}
            {...props}
          />
        </ThemeProvider>,
      );

    it.skipIf(isJSDOM)('draws a contrast band inside the ring of a selected day', async () => {
      const { user } = renderDay(
        createTheme({
          focusVisible: true,
          palette: { primary: { main: '#1976d2', contrastText: 'rgb(1, 2, 3)' } },
        }),
        { selected: true },
      );

      await user.keyboard('{Tab}');

      expect(screen.getByRole('button')).to.have.style('outline-style', 'solid');
      expect(screen.getByRole('button')).to.have.style('outline-offset', '-2px');
      expect(screen.getByRole('button')).to.have.style(
        'box-shadow',
        'rgb(1, 2, 3) 0px 0px 0px 4px inset',
      );
    });

    it.skipIf(isJSDOM)('keeps the outline color set in the theme on a selected day', async () => {
      const { user } = renderDay(createTheme({ focusVisible: { outlineColor: 'rgb(4, 5, 6)' } }), {
        selected: true,
      });

      await user.keyboard('{Tab}');

      expect(screen.getByRole('button')).to.have.style('outline-color', 'rgb(4, 5, 6)');
    });

    it.skipIf(isJSDOM)('widens the contrast band with the ring on a selected day', async () => {
      const { user } = renderDay(
        createTheme({
          focusVisible: { outlineWidth: 4 },
          palette: { primary: { main: '#1976d2', contrastText: 'rgb(1, 2, 3)' } },
        }),
        { selected: true },
      );

      await user.keyboard('{Tab}');

      expect(screen.getByRole('button')).to.have.style('outline-offset', '-4px');
      expect(screen.getByRole('button')).to.have.style(
        'box-shadow',
        'rgb(1, 2, 3) 0px 0px 0px 6px inset',
      );
    });

    it.skipIf(isJSDOM)(
      'uses the box-shadow of the theme ring instead of the contrast band on a selected day',
      async () => {
        const { user } = renderDay(
          createTheme({
            focusVisible: { boxShadow: '0 0 0 4px rgb(7, 8, 9)' },
            palette: { primary: { main: '#1976d2', contrastText: 'rgb(1, 2, 3)' } },
          }),
          { selected: true },
        );

        await user.keyboard('{Tab}');

        expect(screen.getByRole('button')).to.have.style(
          'box-shadow',
          'rgb(7, 8, 9) 0px 0px 0px 4px inset',
        );
      },
    );

    it.skipIf(isJSDOM).each(['none', 'unset'])(
      'keeps the today marker when the theme ring box-shadow is %s',
      async (boxShadow) => {
        const { user } = renderDay(
          createTheme({
            focusVisible: { boxShadow },
            palette: { text: { secondary: 'rgb(7, 8, 9)' } },
          }),
          { today: true },
        );

        await user.keyboard('{Tab}');

        expect(screen.getByRole('button')).to.have.style(
          'box-shadow',
          'rgb(7, 8, 9) 0px 0px 0px 1px inset',
        );
        expect(screen.getByRole('button')).to.have.style('outline-offset', '-4px');
      },
    );

    it.skipIf(isJSDOM)('joins the today marker with the box-shadow of the theme ring', async () => {
      const { user } = renderDay(
        createTheme({
          focusVisible: { insetOverrides: { boxShadow: 'inset 0 0 0 3px rgb(10, 11, 12)' } },
          palette: { text: { secondary: 'rgb(7, 8, 9)' } },
        }),
        { today: true },
      );

      await user.keyboard('{Tab}');

      expect(screen.getByRole('button')).to.have.style(
        'box-shadow',
        'rgb(7, 8, 9) 0px 0px 0px 1px inset, rgb(10, 11, 12) 0px 0px 0px 3px inset',
      );
    });

    describe.skipIf(isJSDOM)('after a real mouse click', () => {
      const sendRealInput = async (send: (input: typeof BrowserUserEvent) => Promise<void>) => {
        const { userEvent } = await import('vitest/browser');
        await act(() => send(userEvent));
      };

      afterEach(() => sendRealInput((input) => input.keyboard('{Tab}')));

      it('marks a focused selected day with the dark fill when the ring does not show', async () => {
        renderDay(
          createTheme({
            focusVisible: true,
            palette: { primary: { main: '#1976d2', dark: 'rgb(4, 5, 6)' } },
          }),
          { selected: true },
        );

        await sendRealInput((input) => input.click(screen.getByRole('button')));
        await sendRealInput((input) => input.unhover(screen.getByRole('button')));

        expect(screen.getByRole('button')).not.to.have.class(buttonBaseClasses.focusVisible);
        await waitFor(() => {
          expect(screen.getByRole('button')).to.have.style('background-color', 'rgb(4, 5, 6)');
        });
      });

      it('lets a style override of :focus win over the focus tint', async () => {
        const StyledDay = styled(PickerDay)({ '&:focus': { backgroundColor: 'rgb(7, 8, 9)' } });
        render(
          <ThemeProvider theme={createTheme({ focusVisible: true })}>
            <StyledDay
              day={adapterToUse.date('2020-02-02')}
              outsideCurrentMonth={false}
              isFirstVisibleCell={false}
              isLastVisibleCell={false}
              onDaySelect={() => {}}
              tabIndex={0}
            />
          </ThemeProvider>,
        );

        await sendRealInput((input) => input.click(screen.getByRole('button')));
        await sendRealInput((input) => input.unhover(screen.getByRole('button')));

        await waitFor(() => {
          expect(screen.getByRole('button')).to.have.style('background-color', 'rgb(7, 8, 9)');
        });
      });

      it('keeps the focus tint on a day focused without the ring', async () => {
        renderDay(
          createTheme({ focusVisible: true, palette: { primary: { main: 'rgb(10, 20, 30)' } } }),
        );

        await sendRealInput((input) => input.click(screen.getByRole('button')));

        expect(screen.getByRole('button')).to.equal(document.activeElement);
        expect(screen.getByRole('button')).not.to.have.class(buttonBaseClasses.focusVisible);
        await waitFor(() => {
          expect(screen.getByRole('button')).to.have.style(
            'background-color',
            'rgba(10, 20, 30, 0.12)',
          );
        });
      });
    });
  });
});
