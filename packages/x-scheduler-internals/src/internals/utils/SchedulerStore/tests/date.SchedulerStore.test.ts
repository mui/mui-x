import {
  addDays,
  createDate,
  ResourceBuilder,
  setSystemTimezone,
  startOfDay,
  storeClasses,
} from 'test/utils/scheduler';
import { isJSDOM } from 'test/utils/skipIf';
import { vi, describe, it, expect, onTestFinished } from 'vitest';

const DEFAULT_PARAMS = { events: [], resources: [ResourceBuilder.new().build()] };

storeClasses.forEach((storeClass) => {
  describe(`Date - ${storeClass.name}`, () => {
    describe('Method: goToToday', () => {
      it('should set visibleDate to startOfDay(new Date()) and calls onVisibleDateChange when is uncontrolled', () => {
        const onVisibleDateChange = vi.fn();
        const yesterday = addDays(startOfDay(new Date()), -1);
        const store = new storeClass.Value({
          ...DEFAULT_PARAMS,
          onVisibleDateChange,
          defaultVisibleDate: yesterday,
        });

        store.goToToday({} as any);

        const expected = startOfDay(new Date());
        expect(store.state.visibleDate).toEqualDateTime(expected);
        expect(onVisibleDateChange.mock.calls.length).to.equal(1);
        expect(onVisibleDateChange.mock.lastCall?.[0]).toEqualDateTime(expected);
      });

      it('should use the provided display timezone when going to today (uncontrolled)', () => {
        const onVisibleDateChange = vi.fn();
        const displayTimezone = 'Pacific/Kiritimati';

        const yesterday = addDays(startOfDay(new Date()), -1);

        const store = new storeClass.Value({
          ...DEFAULT_PARAMS,
          defaultVisibleDate: yesterday,
          onVisibleDateChange,
          displayTimezone,
        });

        store.goToToday({} as any);

        const expected = startOfDay(new Date(), displayTimezone);

        expect(store.state.visibleDate.getTime()).to.equal(expected.getTime());
        expect(store.state.displayTimezone).to.equal(displayTimezone);
        expect(onVisibleDateChange.mock.calls.length).to.equal(1);
        expect(onVisibleDateChange.mock.lastCall![0].getTime()).to.equal(expected.getTime());
      });

      // Browsers cannot change their timezone through process.env.TZ.
      it.skipIf(!isJSDOM)(
        'should go to the end of the gap when the default timezone skips midnight',
        () => {
          vi.useFakeTimers();
          onTestFinished(() => {
            vi.useRealTimers();
          });
          // Havana skips from 00:00 to 01:00 on March 8th, 2026.
          setSystemTimezone('America/Havana');
          vi.setSystemTime(new Date('2026-03-08T12:00:00Z'));
          const onVisibleDateChange = vi.fn();
          const store = new storeClass.Value({
            ...DEFAULT_PARAMS,
            defaultVisibleDate: createDate('2026-03-01T12:00:00Z'),
            onVisibleDateChange,
          });

          store.goToToday({} as any);

          expect(onVisibleDateChange.mock.lastCall![0].getTime()).to.equal(
            Date.parse('2026-03-08T05:00:00Z'),
          );
        },
      );
    });

    describe('Method: goToDate', () => {
      it('should set visibleDate to the provided date and call onVisibleDateChange when uncontrolled', () => {
        const onVisibleDateChange = vi.fn();
        const initialDate = createDate('2025-05-26T00:00:00Z');
        const targetDate = createDate('2025-06-15T10:30:00Z');
        const store = new storeClass.Value({
          ...DEFAULT_PARAMS,
          onVisibleDateChange,
          defaultVisibleDate: initialDate,
        });

        store.goToDate(targetDate, {} as any);

        expect(store.state.visibleDate).toEqualDateTime(targetDate);
        expect(onVisibleDateChange.mock.calls.length).to.equal(1);
        expect(onVisibleDateChange.mock.lastCall?.[0]).toEqualDateTime(targetDate);
      });

      it('should not change state but call onVisibleDateChange when controlled', () => {
        const onVisibleDateChange = vi.fn();
        const controlledDate = createDate('2025-07-01T00:00:00Z');
        const targetDate = createDate('2025-08-15T00:00:00Z');
        const store = new storeClass.Value({
          ...DEFAULT_PARAMS,
          visibleDate: controlledDate,
          onVisibleDateChange,
        });

        store.goToDate(targetDate, {} as any);

        expect(store.state.visibleDate).toEqualDateTime(controlledDate);
        expect(onVisibleDateChange.mock.calls.length).to.equal(1);
        expect(onVisibleDateChange.mock.lastCall?.[0]).toEqualDateTime(targetDate);
      });

      it('should do nothing if already at the target date', () => {
        const onVisibleDateChange = vi.fn();
        const targetDate = createDate('2025-05-26T00:00:00Z');
        const store = new storeClass.Value({
          ...DEFAULT_PARAMS,
          defaultVisibleDate: targetDate,
          onVisibleDateChange,
        });

        store.goToDate(targetDate, {} as any);

        expect(store.state.visibleDate).toEqualDateTime(targetDate);
        expect(onVisibleDateChange.mock.calls.length).to.equal(0);
      });

      it('should pass the DOM event and the "none" reason to onVisibleDateChange', () => {
        const onVisibleDateChange = vi.fn();
        const nativeEvent = new Event('click');
        const store = new storeClass.Value({ ...DEFAULT_PARAMS, onVisibleDateChange });

        store.goToDate(createDate('2025-06-15T10:30:00Z'), { nativeEvent } as any);

        const eventDetails = onVisibleDateChange.mock.lastCall?.[1];
        expect(eventDetails.reason).to.equal('none');
        expect(eventDetails.event).to.equal(nativeEvent);
      });
    });

    describe('Action: setVisibleDate', () => {
      it('should set visibleDate and report an imperative action when uncontrolled', () => {
        const onVisibleDateChange = vi.fn();
        const targetDate = createDate('2025-06-15T10:30:00Z');
        const store = new storeClass.Value({
          ...DEFAULT_PARAMS,
          onVisibleDateChange,
          defaultVisibleDate: createDate('2025-05-26T00:00:00Z'),
        });

        store.buildActions().setVisibleDate(targetDate);

        expect(store.state.visibleDate).toEqualDateTime(targetDate);
        expect(onVisibleDateChange.mock.calls.length).to.equal(1);
        expect(onVisibleDateChange.mock.lastCall?.[0]).toEqualDateTime(targetDate);
        expect(onVisibleDateChange.mock.lastCall?.[1].reason).to.equal('imperative-action');
      });

      it('should not change state but call onVisibleDateChange when controlled', () => {
        const onVisibleDateChange = vi.fn();
        const controlledDate = createDate('2025-07-01T00:00:00Z');
        const targetDate = createDate('2025-08-15T00:00:00Z');
        const store = new storeClass.Value({
          ...DEFAULT_PARAMS,
          visibleDate: controlledDate,
          onVisibleDateChange,
        });

        store.buildActions().setVisibleDate(targetDate);

        expect(store.state.visibleDate).toEqualDateTime(controlledDate);
        expect(onVisibleDateChange.mock.lastCall?.[0]).toEqualDateTime(targetDate);
      });

      it('should not change state when onVisibleDateChange cancels the change', () => {
        const initialDate = createDate('2025-05-26T00:00:00Z');
        const store = new storeClass.Value({
          ...DEFAULT_PARAMS,
          defaultVisibleDate: initialDate,
          onVisibleDateChange: (_, eventDetails) => eventDetails.cancel(),
        });

        store.buildActions().setVisibleDate(createDate('2025-06-15T10:30:00Z'));

        expect(store.state.visibleDate).toEqualDateTime(initialDate);
      });
    });
  });
});
