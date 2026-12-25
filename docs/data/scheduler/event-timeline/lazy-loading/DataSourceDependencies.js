import * as React from 'react';
import { dependenciesFeature } from '@mui/x-scheduler-premium/dependencies';
import { dataSourceFeature } from '@mui/x-scheduler-premium/data-source';
import { EventTimelinePremium } from '@mui/x-scheduler-premium/event-timeline-premium';

const features = {
  dataSource: dataSourceFeature,
  dependencies: dependenciesFeature,
};

const resources = [
  { id: 'design', title: 'Design', eventColor: 'purple' },
  { id: 'development', title: 'Development', eventColor: 'blue' },
  { id: 'qa', title: 'QA', eventColor: 'amber' },
];

let events = [
  {
    id: 'wireframes',
    title: 'Wireframes',
    start: '2025-07-01T09:00:00',
    end: '2025-07-02T17:00:00',
    resource: 'design',
  },
  {
    id: 'build',
    title: 'Build',
    start: '2025-07-03T09:00:00',
    end: '2025-07-04T17:00:00',
    resource: 'development',
  },
  {
    id: 'testing',
    title: 'Testing',
    start: '2025-07-07T09:00:00',
    end: '2025-07-08T17:00:00',
    resource: 'qa',
  },
];

let dependencies = [
  { id: 'd1', source: 'wireframes', target: 'build', type: 'FinishToStart' },
  { id: 'd2', source: 'build', target: 'testing', type: 'FinishToStart' },
];

const wait = () =>
  new Promise((resolve) => {
    setTimeout(resolve, 1000);
  });

function applyChanges(items, changes) {
  return items
    .filter((item) => !changes.deleted.some(({ id }) => id === item.id))
    .map(
      (item) =>
        changes.updated.find(({ model }) => model.id === item.id)?.model ?? item,
    )
    .concat(changes.created);
}

const dataSource = {
  getEvents: async () => {
    await wait();
    return { events };
  },
  capabilities: {
    dependencies: {
      getDependencies: async () => {
        await wait();
        return { dependencies };
      },
    },
    editing: {
      persist: async ({ changes }) => {
        await wait();
        events = applyChanges(events, changes.events);
        dependencies = applyChanges(dependencies, changes.dependencies);
        return {
          action: 'accept',
          events: { created: changes.events.created },
          dependencies: { created: changes.dependencies.created },
        };
      },
    },
  },
};

export default function DataSourceDependencies() {
  return (
    <div style={{ height: '300px', width: '100%', overflow: 'auto' }}>
      <EventTimelinePremium
        dataSource={dataSource}
        resources={resources}
        features={features}
        defaultVisibleDate={new Date('2025-07-01T00:00:00')}
        defaultPreset="dayAndMonth"
      />
    </div>
  );
}
