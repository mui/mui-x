import { ExtendableEventCalendarStore } from '@mui/x-scheduler-internals/use-event-calendar';
import type { EventCalendarViewDefinition } from '@mui/x-scheduler-internals/models';
import { warnMissingDataSourceFeature } from '../internals/data-source/warnMissingDataSourceFeature';
import type { EventCalendarPremiumLazyLoadingPlugin } from './plugins/EventCalendarPremiumLazyLoadingPlugin';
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
  declare public lazyLoading: EventCalendarPremiumLazyLoadingPlugin<TEvent> | null;

  public constructor(parameters: EventCalendarPremiumStoreParameters<TEvent, TResource>) {
    super(
      parameters,
      'EventCalendarPremiumStore',
      parameters.storeFeatures?.recurringEvents ?? null,
    );

    const feature = parameters.storeFeatures?.dataSource;
    if (!feature) {
      this.lazyLoading = null;
      warnMissingDataSourceFeature(parameters.dataSource);
      return;
    }
    this.lazyLoading = this.disposables.use(feature.createCalendarPlugin(this));
    this.holdSave = this.lazyLoading.holdSave;
  }

  protected onParametersUpdated() {
    if (this.lazyLoading) {
      this.lazyLoading.handleParametersUpdated();
    } else {
      warnMissingDataSourceFeature(this.parameters.dataSource);
    }
  }

  public prepareInitialView(definition: EventCalendarViewDefinition) {
    this.lazyLoading?.prepareInitialView(definition);
  }
}
