import { ExtendableEventCalendarStore } from '@mui/x-scheduler-internals/use-event-calendar';
import type { EventCalendarViewDefinition } from '@mui/x-scheduler-internals/models';
import { EventCalendarPremiumLazyLoadingPlugin } from './plugins/EventCalendarPremiumLazyLoadingPlugin';
import type { EventCalendarPremiumStoreParameters } from './EventCalendarPremiumStore.types';

/**
 * Premium version of EventCalendarStore with premium plugins.
 */
export class EventCalendarPremiumStore<
  TEvent extends object,
  TResource extends object,
> extends ExtendableEventCalendarStore<
  TEvent,
  TResource,
  EventCalendarPremiumStoreParameters<TEvent, TResource>
> {
  declare public lazyLoading: EventCalendarPremiumLazyLoadingPlugin<TEvent>;

  public constructor(parameters: EventCalendarPremiumStoreParameters<TEvent, TResource>) {
    super(
      parameters,
      'EventCalendarPremiumStore',
      parameters.storeFeatures?.recurringEvents ?? null,
    );

    this.lazyLoading = this.disposables.use(
      new EventCalendarPremiumLazyLoadingPlugin<TEvent>(this),
    );
    this.holdSave = this.lazyLoading.holdSave;
  }

  protected onParametersUpdated() {
    this.lazyLoading.handleParametersUpdated();
  }

  public prepareInitialView(definition: EventCalendarViewDefinition) {
    this.lazyLoading.prepareInitialView(definition);
  }
}
