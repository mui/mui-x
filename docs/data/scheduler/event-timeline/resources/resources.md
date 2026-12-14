---
productId: x-scheduler
packageName: '@mui/x-scheduler-premium'
githubLabel: 'scope: scheduler'
components: EventTimelinePremium
---

# Event Timeline - Resources

<p class="description">Define resources to group events, with support for nested hierarchies, custom colors, and visibility controls.</p>

{{"component": "@mui/internal-core-docs/ComponentLinkHeader", "design": false}}

## Define resources

Use the `resources` prop to define available resources, and the `resource` property on the event model to link an event to its resource:

```tsx
const events = [
  { resource: 'work' /** other properties */ },
  { resource: 'holidays' /** other properties */ },
];

const resources = [
  { title: 'Work', id: 'work' },
  { title: 'Holidays', id: 'holidays' },
];

<EventTimelinePremium events={events} resources={resources} />;
```

Assign a resource to every event: the Event Timeline renders each event in the row of its resource, and doesn't render events without one.

## Nested resources

Use the `children` property to create hierarchical resource structures:

```tsx
const resources = [
  {
    id: 'engineering',
    title: 'Engineering',
    children: [
      {
        id: 'frontend',
        title: 'Frontend',
        children: [
          { id: 'web-app', title: 'Web App' },
          { id: 'mobile-app', title: 'Mobile App' },
        ],
      },
    ],
  },
];
```

{{"demo": "NestedResources.js", "bg": "inline", "defaultCodeOpen": false}}

### Default collapsed resources

Use the `defaultCollapsedResources` prop to initialize the collapsed resources.
A collapsed resource hides the rows of its descendants.
A resource is expanded unless it is present in the object with a `true` value.

{{"demo": "DefaultCollapsedResources.js", "bg": "inline", "defaultCodeOpen": false}}

### Controlled collapsed resources

Use the `collapsedResources` and `onCollapsedResourcesChange` props to control the collapsed resources:

```tsx
const [collapsedResources, setCollapsedResources] = React.useState<
  Record<string, boolean>
>({});

return (
  <EventTimelinePremium
    collapsedResources={collapsedResources}
    onCollapsedResourcesChange={setCollapsedResources}
  />
);
```

## Visible resources

### Default visible resources

Use the `defaultVisibleResources` prop to initialize the visible resources.
A resource is visible if it's absent from the object or set to `true`.

{{"demo": "DefaultVisibleResources.js", "bg": "inline", "defaultCodeOpen": false}}

### Controlled visible resources

Use the `visibleResources` and `onVisibleResourcesChange` props to control the visible resources:

```tsx
const [visibleResources, setVisibleResources] = React.useState<
  Record<string, boolean>
>({});

return (
  <EventTimelinePremium
    visibleResources={visibleResources}
    onVisibleResourcesChange={setVisibleResources}
  />
);
```

## Require a resource

The Event Timeline requires a resource on every event by default.
Users can't save an event from the event dialog until they select a resource.
Pass `shouldEventRequireResource={false}` to allow events without a resource, which the Event Timeline doesn't render:

```tsx
<EventTimelinePremium shouldEventRequireResource={false} />
```

## Multiple resources per event

Pass an array to the `resource` property to assign an event to several resources:

```ts
const event = {
  // ...other properties
  resource: ['team-a', 'team-b'],
};
```

{{"demo": "MultipleResourcesPerEvent.js", "bg": "inline", "defaultCodeOpen": false}}

The Event Timeline renders the event in the row of each of its resources.

The event dialog edits a `resource` string with a single-select picker, and a `resource` array with a multi-select picker.
Saving the event keeps that shape: a cleared string becomes `undefined`, and a cleared array becomes `[]`.

Use the `canHaveMultipleResources` option of the `eventCreation` prop to choose the picker for new events and for events without a resource:

```tsx
<EventTimelinePremium eventCreation={{ canHaveMultipleResources: true }} />
```

Without it, the picker matches the shape of the first `resource` in the `events` prop, and is a multi-select when no event has a `resource`.

## Resource properties

### Color

Use the `eventColor` property to define a resource's color:

{{"demo": "ColorPalettes.js", "bg": "inline", "defaultCodeOpen": false}}

An event takes its color from, in order of priority:

1. The `color` property of the event.
2. The `eventColor` property of the resource of the row it's rendered in, or of the closest parent resource that has one. An event with several resources can have a different color in each row.
3. The `eventColor` prop of the Event Timeline, `'teal'` by default.

### Drag interactions

Use the `areEventsDraggable` property to prevent dragging a resource's events to a different time slot:

```ts
const resource = {
  // ...other properties
  areEventsDraggable: false,
};
```

Use the `areEventsResizable` property to prevent resizing a resource's events by dragging their start or end edge:

```ts
const resource = {
  // ...other properties
  areEventsResizable: false,
};
```

Set it to `"start"` or `"end"` to enable resizing only for one side:

```ts
const resource = {
  // ...other properties
  areEventsResizable: 'end',
};
```

See [Drag interactions](/x/react-scheduler/event-timeline/drag-interactions/) for details.

### Read-only

Use the `areEventsReadOnly` property to mark all events of a resource as read-only:

```ts
const resource = {
  // ...other properties
  areEventsReadOnly: true,
};
```

See [Editing—Read-only](/x/react-scheduler/event-timeline/editing/#read-only) for details.

## Resource column label

Use the `resourceColumnLabel` prop to customize the header of the resource column:

{{"demo": "ResourceColumnLabel.js", "bg": "inline", "defaultCodeOpen": false}}

## Custom resource title

Use the `timelineResourceTitle` slot to replace the text rendered inside a resource title cell.
The slot receives the `resource` and renders next to the legend color and the collapse toggle.

{{"demo": "ResourceTitleSlot.js", "bg": "inline", "defaultCodeOpen": false}}

Keep some text in the slot: screen readers announce it when the title cell has focus.
When you add a tooltip, pass `describeChild` to it, as the demo does, so the tooltip doesn't replace that text.
Links, buttons, and inputs in the slot keep their own behavior: activating them doesn't toggle the collapse.
See [Keyboard interactions](/x/react-scheduler/accessibility/#event-timeline) for the keyboard shortcuts.

### Typing custom slot props

Pass extra props to the slot through `slotProps.timelineResourceTitle` and type them by augmenting the `TimelineResourceTitlePropsOverrides` interface:

```tsx
declare module '@mui/x-scheduler-premium/models' {
  interface TimelineResourceTitlePropsOverrides {
    showOwner?: boolean;
  }
}

<EventTimelinePremium
  slots={{ timelineResourceTitle: ResourceTitle }}
  slotProps={{ timelineResourceTitle: { showOwner: true } }}
/>;
```

## Store data in custom properties

Use the `resourceModelStructure` prop to define how to read resource properties when your data doesn't match the expected model:

```tsx
const resourceModelStructure = {
  title: {
    getter: (resource) => resource.name,
  },
};

function Timeline() {
  return (
    <EventTimelinePremium
      resources={[{ name: 'Resource 1' /** ... */ }]}
      resourceModelStructure={resourceModelStructure}
    />
  );
}
```

{{"demo": "TitleProperty.js", "bg": "inline", "defaultCodeOpen": false}}
