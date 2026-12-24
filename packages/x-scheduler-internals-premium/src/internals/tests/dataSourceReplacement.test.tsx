import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { createRenderer, waitFor } from '@mui/internal-test-utils';
import { DEFAULT_TESTING_VISIBLE_DATE, EventBuilder, ResourceBuilder } from 'test/utils/scheduler';
import { schedulerOtherSelectors } from '@mui/x-scheduler-internals/scheduler-selectors';
import { useEventCalendarPremium } from '../../use-event-calendar-premium/useEventCalendarPremium';
import { useExtractEventCalendarPremiumParameters } from '../../use-event-calendar-premium/useExtractEventCalendarPremiumParameters';
import { useEventTimelinePremium } from '../../use-event-timeline-premium/useEventTimelinePremium';
import { useExtractEventTimelinePremiumParameters } from '../../use-event-timeline-premium/useExtractEventTimelinePremiumParameters';
import { dataSourceStoreFeature } from '../features/dataSourceStoreFeature';

const storeFeatures = { dataSource: dataSourceStoreFeature };
const RESOURCES = [ResourceBuilder.new().id('r1').build()];

const createSource = (id: string) => ({
  getEvents: vi.fn(async () => ({
    events: [
      EventBuilder.new().id(id).singleDay(DEFAULT_TESTING_VISIBLE_DATE.toISOString()).build(),
    ],
  })),
  capabilities: {
    editing: {
      persist: async () => {},
    },
  },
});

describe('Data source replacement', () => {
  const { render } = createRenderer();

  [
    {
      name: 'useEventCalendarPremium',
      useStore: (props: any): any => {
        const { parameters } = useExtractEventCalendarPremiumParameters<any, any, any>(props);
        return useEventCalendarPremium({ ...parameters, storeFeatures });
      },
    },
    {
      name: 'useEventTimelinePremium',
      useStore: (props: any): any => {
        const { parameters } = useExtractEventTimelinePremiumParameters<any, any, any>(props);
        return useEventTimelinePremium({ ...parameters, storeFeatures });
      },
    },
  ].forEach(({ name, useStore }) => {
    it(`should load from the new source when only \`dataSource\` changes in ${name}`, async () => {
      const storeRef: { current: any } = { current: null };
      function Test(props: any) {
        const store = useStore({
          resources: RESOURCES,
          defaultVisibleDate: DEFAULT_TESTING_VISIBLE_DATE,
          ...props,
        });
        React.useEffect(() => {
          storeRef.current = store;
        }, [store]);
        return null;
      }
      const first = createSource('first');
      const second = createSource('second');
      const { setProps } = render(<Test dataSource={first} />);
      if (storeRef.current.setViewDefinition) {
        storeRef.current.setViewDefinition({
          siblingVisibleDateGetter: ({ visibleDate }: any) => visibleDate,
          visibleDaysSelector: (state: any) => [schedulerOtherSelectors.visiblePlainDate(state)],
        });
      }
      await waitFor(() => expect(first.getEvents.mock.calls.length).to.be.greaterThan(0));
      setProps({ dataSource: second });
      await waitFor(() => expect(second.getEvents.mock.calls.length).to.equal(1));
    });
  });
});
