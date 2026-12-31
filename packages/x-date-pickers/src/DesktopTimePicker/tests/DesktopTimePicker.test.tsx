import * as React from 'react';
import { screen, waitFor } from '@mui/internal-test-utils';
import { DesktopTimePicker } from '@mui/x-date-pickers/DesktopTimePicker';
import { pickersLayoutClasses } from '@mui/x-date-pickers/PickersLayout';
import {
  renderDigitalClockTimeView,
  renderMultiSectionDigitalClockTimeView,
} from '@mui/x-date-pickers/timeViewRenderers';
import { adapterToUse, createPickerRenderer, openPicker } from 'test/utils/pickers';
import { isJSDOM } from 'test/utils/skipIf';
import { vi, describe, it, expect } from 'vitest';

describe('<DesktopTimePicker />', () => {
  const { render } = createPickerRenderer();

  describe('rendering behavior', () => {
    it('should render "accept" action and 3 time sections by default', () => {
      render(<DesktopTimePicker open />);

      expect(screen.getByRole('button', { name: 'OK' })).not.to.equal(null);
      expect(screen.getByRole('listbox', { name: 'Select hours' })).not.to.equal(null);
      expect(screen.getByRole('option', { name: '1 hour' })).not.to.equal(null);
      expect(screen.getByRole('listbox', { name: 'Select minutes' })).not.to.equal(null);
      expect(screen.getByRole('option', { name: '5 minutes' })).not.to.equal(null);
      expect(screen.getByRole('listbox', { name: 'Select meridiem' })).not.to.equal(null);
      expect(screen.getByRole('option', { name: 'AM' })).not.to.equal(null);
    });

    it('should render single column Picker given big enough "thresholdToRenderTimeInASingleColumn" number', () => {
      render(<DesktopTimePicker open thresholdToRenderTimeInASingleColumn={1000} />);

      expect(screen.getByRole('listbox', { name: 'Select time' })).not.to.equal(null);
      expect(screen.getByRole('option', { name: '09:35 AM' })).not.to.equal(null);
    });

    it('should render single column Picker given big enough "timeSteps.minutes" number', () => {
      render(<DesktopTimePicker open timeSteps={{ minutes: 60 }} />);

      expect(screen.getByRole('listbox', { name: 'Select time' })).not.to.equal(null);
      expect(screen.getByRole('option', { name: '09:00 AM' })).not.to.equal(null);
    });

    it('should correctly use all "timeSteps"', () => {
      render(
        <DesktopTimePicker
          open
          views={['hours', 'minutes', 'seconds']}
          timeSteps={{ hours: 3, minutes: 15, seconds: 20 }}
        />,
      );

      Array.from({ length: 12 / 3 }).forEach((_, i) => {
        expect(screen.getByRole('option', { name: `${i * 3 || 12} hours` })).not.to.equal(null);
      });
      Array.from({ length: 60 / 15 }).forEach((_, i) => {
        expect(screen.getByRole('option', { name: `${i * 15} minutes` })).not.to.equal(null);
      });
      Array.from({ length: 60 / 20 }).forEach((_, i) => {
        expect(screen.getByRole('option', { name: `${i * 20} seconds` })).not.to.equal(null);
      });
    });
  });

  describe('selecting behavior', () => {
    it('should accept the same time again after the parent resets the value', async () => {
      const onChange = vi.fn();
      const onAccept = vi.fn();
      const { user, setProps } = render(
        <DesktopTimePicker
          value={adapterToUse.date('2018-01-01T08:00:00')}
          timeSteps={{ minutes: 60 }}
          slotProps={{ digitalClockItem: { disableRipple: true } }}
          onChange={onChange}
          onAccept={onAccept}
        />,
      );

      async function selectNine() {
        await openPicker(user, { type: 'time' });
        await user.click(screen.getByRole('option', { name: '09:00 AM' }));
        setProps({ value: onChange.mock.lastCall?.[0] });
      }

      await selectNine();
      expect(onAccept.mock.calls.length).to.equal(0);
      await user.click(screen.getByRole('button', { name: 'OK' }));
      expect(onAccept.mock.calls.length).to.equal(1);

      setProps({ value: adapterToUse.date('2018-01-01T08:00:00') });
      await selectNine();
      expect(onAccept.mock.calls.length).to.equal(1);
      await user.click(screen.getByRole('button', { name: 'OK' }));
      expect(onAccept.mock.calls.length).to.equal(2);
      expect(onAccept.mock.lastCall?.[0]).toEqualDateTime(new Date(2018, 0, 1, 9));
    });

    it('should call "onAccept", "onChange", and "onClose" when selecting a single option', async () => {
      const onChange = vi.fn();
      const onAccept = vi.fn();
      const onClose = vi.fn();

      const { user } = render(
        <DesktopTimePicker
          timeSteps={{ minutes: 60 }}
          onChange={onChange}
          onAccept={onAccept}
          onClose={onClose}
          referenceDate={adapterToUse.date('2018-01-01')}
        />,
      );

      await openPicker(user, { type: 'time' });

      await user.click(screen.getByRole('option', { name: '09:00 AM' }));
      expect(onChange.mock.calls.length).to.equal(1);
      expect(onChange.mock.lastCall?.[0]).toEqualDateTime(new Date(2018, 0, 1, 9, 0));
      // closeOnSelect false by default
      expect(onAccept.mock.calls.length).to.equal(0);
      expect(onClose.mock.calls.length).to.equal(0);

      // Click on 'accept' action to close the picker
      await user.click(screen.getByText(/ok/i));
      expect(onAccept.mock.calls.length).to.equal(1);
      expect(onClose.mock.calls.length).to.equal(1);
    });

    // A minifier can give the renderers the same name (Turbopack gives both an empty one)
    it('should not add the meridiem view to a custom "hours" renderer with the same function name', async () => {
      const onClose = vi.fn();
      const hoursRenderer: typeof renderDigitalClockTimeView = (props) =>
        renderDigitalClockTimeView(props);
      Object.defineProperty(hoursRenderer, 'name', {
        value: renderMultiSectionDigitalClockTimeView.name,
      });

      const { user } = render(
        <DesktopTimePicker
          views={['hours']}
          viewRenderers={{ hours: hoursRenderer }}
          closeOnSelect
          onClose={onClose}
          referenceDate={adapterToUse.date('2018-01-01')}
        />,
      );

      await openPicker(user, { type: 'time' });

      await user.click(screen.getByRole('option', { name: '09:00 AM' }));
      expect(onClose.mock.calls.length).to.equal(1);
    });

    it('should call "onAccept", "onChange", and "onClose" when selecting all section', async () => {
      const onChange = vi.fn();
      const onAccept = vi.fn();
      const onClose = vi.fn();

      const { user } = render(
        <DesktopTimePicker
          onChange={onChange}
          onAccept={onAccept}
          onClose={onClose}
          referenceDate={adapterToUse.date('2018-01-01')}
        />,
      );

      await openPicker(user, { type: 'time' });

      await user.click(screen.getByRole('option', { name: '2 hours' }));
      expect(onChange.mock.calls.length).to.equal(1);
      expect(onAccept.mock.calls.length).to.equal(0);
      expect(onClose.mock.calls.length).to.equal(0);

      await user.click(screen.getByRole('option', { name: '15 minutes' }));
      expect(onChange.mock.calls.length).to.equal(2);
      expect(onAccept.mock.calls.length).to.equal(0);
      expect(onClose.mock.calls.length).to.equal(0);

      await user.click(screen.getByRole('option', { name: 'PM' }));
      expect(onChange.mock.calls.length).to.equal(3);
      // closeOnSelect false by default
      expect(onAccept.mock.calls.length).to.equal(0);
      expect(onClose.mock.calls.length).to.equal(0);

      // Click on 'accept' action to close the picker
      await user.click(screen.getByText(/ok/i));
      expect(onAccept.mock.calls.length).to.equal(1);
      expect(onClose.mock.calls.length).to.equal(1);
    });

    it('should allow out of order section selection', async () => {
      const onChange = vi.fn();
      const onAccept = vi.fn();
      const onClose = vi.fn();

      const { user } = render(
        <DesktopTimePicker
          onChange={onChange}
          onAccept={onAccept}
          onClose={onClose}
          referenceDate={adapterToUse.date('2018-01-01')}
        />,
      );

      await openPicker(user, { type: 'time' });

      await user.click(screen.getByRole('option', { name: '15 minutes' }));
      expect(onChange.mock.calls.length).to.equal(1);
      expect(onAccept.mock.calls.length).to.equal(0);
      expect(onClose.mock.calls.length).to.equal(0);

      await user.click(screen.getByRole('option', { name: '2 hours' }));
      expect(onChange.mock.calls.length).to.equal(2);
      expect(onAccept.mock.calls.length).to.equal(0);
      expect(onClose.mock.calls.length).to.equal(0);

      await user.click(screen.getByRole('option', { name: '25 minutes' }));
      expect(onChange.mock.calls.length).to.equal(3);
      expect(onAccept.mock.calls.length).to.equal(0);
      expect(onClose.mock.calls.length).to.equal(0);

      await user.click(screen.getByRole('option', { name: 'PM' }));
      expect(onChange.mock.calls.length).to.equal(4);
      // closeOnSelect false by default
      expect(onAccept.mock.calls.length).to.equal(0);
      expect(onClose.mock.calls.length).to.equal(0);

      // Click on 'accept' action to close the picker
      await user.click(screen.getByText(/ok/i));
      expect(onAccept.mock.calls.length).to.equal(1);
      expect(onClose.mock.calls.length).to.equal(1);
    });

    it('should finish selection when selecting only the last section', async () => {
      const onChange = vi.fn();
      const onAccept = vi.fn();
      const onClose = vi.fn();

      const { user } = render(
        <DesktopTimePicker
          onChange={onChange}
          onAccept={onAccept}
          onClose={onClose}
          referenceDate={adapterToUse.date('2018-01-01')}
        />,
      );

      await openPicker(user, { type: 'time' });

      await user.click(screen.getByRole('option', { name: 'PM' }));
      expect(onChange.mock.calls.length).to.equal(1);
      // closeOnSelect false by default
      expect(onAccept.mock.calls.length).to.equal(0);
      expect(onClose.mock.calls.length).to.equal(0);

      // Click on 'accept' action to close the picker
      await user.click(screen.getByText(/ok/i));
      expect(onAccept.mock.calls.length).to.equal(1);
      expect(onClose.mock.calls.length).to.equal(1);
    });
  });

  describe('focus behavior', () => {
    it('should close the Picker and move focus to the text field when clicking it', async () => {
      const { user } = render(
        <React.Fragment>
          <input aria-label="decoy" />
          <DesktopTimePicker />
        </React.Fragment>,
      );

      await user.click(screen.getByRole('button', { name: 'Choose time' }));

      const decoyInput = screen.getByRole('textbox', { name: 'decoy' });
      await user.click(decoyInput);

      await waitFor(() => expect(screen.queryByRole('dialog')).to.equal(null));
      // the input should be focused—the new active element
      expect(document.activeElement!).to.equal(decoyInput);
    });

    it('should close the Picker with digital clock and move focus to the text field when clicking it', async () => {
      const { user } = render(
        <React.Fragment>
          <input aria-label="decoy" />
          <DesktopTimePicker timeSteps={{ minutes: 60 }} />
        </React.Fragment>,
      );

      await user.click(screen.getByRole('button', { name: 'Choose time' }));

      const decoyInput = screen.getByRole('textbox', { name: 'decoy' });
      await user.click(decoyInput);

      await waitFor(() => expect(screen.queryByRole('dialog')).to.equal(null));
      // the input should be focused—the new active element
      expect(document.activeElement!).to.equal(decoyInput);
    });
  });

  // See https://github.com/mui/mui-x/issues/18818
  // Needs layout
  describe.skipIf(isJSDOM)('layout', () => {
    function getFirstLayoutColumnWidth() {
      const root = document.querySelector<HTMLElement>(`.${pickersLayoutClasses.root}`)!;
      return parseFloat(getComputedStyle(root).gridTemplateColumns.split(' ')[0]);
    }

    it('should not render an empty first column in portrait orientation', () => {
      render(<DesktopTimePicker open views={['hours']} ampm={false} orientation="portrait" />);

      expect(getFirstLayoutColumnWidth()).to.equal(0);
    });

    it('should not render an empty first column in landscape orientation', () => {
      render(<DesktopTimePicker open views={['hours']} ampm={false} orientation="landscape" />);

      expect(getFirstLayoutColumnWidth()).to.equal(0);
    });

    it('should keep the action bar below the toolbar in landscape orientation', () => {
      render(
        <DesktopTimePicker
          open
          views={['hours']}
          ampm={false}
          orientation="landscape"
          slotProps={{ toolbar: { hidden: false } }}
        />,
      );

      const actionBar = document.querySelector<HTMLElement>(`.${pickersLayoutClasses.actionBar}`)!;
      expect(getComputedStyle(actionBar).gridColumnStart).to.equal('1');
    });
  });
});
