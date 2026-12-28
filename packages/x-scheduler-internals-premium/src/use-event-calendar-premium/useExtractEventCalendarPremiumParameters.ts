import * as React from 'react';
import { useExtractEventCalendarParameters } from '@mui/x-scheduler-internals/use-event-calendar';
import type { EventCalendarPremiumParameters } from './EventCalendarPremiumStore.types';

/**
 * Extracts the Event Calendar Premium parameters from the props.
 * Wraps the community hook, taking care of the Premium-only parameters it does not know about.
 */
export function useExtractEventCalendarPremiumParameters<
  TEvent extends object,
  TResource extends object,
  P extends EventCalendarPremiumParameters<TEvent, TResource>,
>(props: P): UseExtractEventCalendarPremiumParametersReturnValue<TEvent, TResource, P> {
  const { dataSource, ...communityProps } = props;

  const { parameters: baseParameters, forwardedProps } = useExtractEventCalendarParameters<
    TEvent,
    TResource,
    Omit<P, 'dataSource'>
  >(communityProps);

  const parameters: EventCalendarPremiumParameters<TEvent, TResource> = React.useMemo(
    () => ({ ...baseParameters, dataSource }),
    [baseParameters, dataSource],
  );

  return {
    parameters,
    // Already `Omit<Omit<P, 'dataSource'>, keyof EventCalendarParameters>`, which TypeScript
    // cannot reduce to the equivalent flat `Omit` while `P` is generic.
    forwardedProps: forwardedProps as Omit<
      P,
      keyof EventCalendarPremiumParameters<TEvent, TResource>
    >,
  };
}

interface UseExtractEventCalendarPremiumParametersReturnValue<
  TEvent extends object,
  TResource extends object,
  P extends EventCalendarPremiumParameters<TEvent, TResource>,
> {
  parameters: EventCalendarPremiumParameters<TEvent, TResource>;
  forwardedProps: Omit<P, keyof EventCalendarPremiumParameters<TEvent, TResource>>;
}
