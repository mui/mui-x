---
productId: x-scheduler
packageName: '@mui/x-scheduler'
githubLabel: 'scope: scheduler'
components: EventCalendar, EventCalendarPremium
---

# Event Calendar - Resources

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

<EventCalendar events={events} resources={resources} />;
```

## Nested resources

Use the `children` property to create hierarchical resource structures:

```tsx
const resources = [
  {
    id: 'academics',
    title: 'Academics',
    children: [
      {
        id: 'stem',
        title: 'STEM',
        children: [
          { id: 'computer-science', title: 'Computer Science' },
          { id: 'mathematics', title: 'Mathematics' },
        ],
      },
    ],
  },
];
```

{{"demo": "NestedResources.js", "bg": "inline", "defaultCodeOpen": false}}

### Default collapsed resources

Use the `defaultCollapsedResources` prop to initialize the collapsed resources.
A collapsed resource hides its descendants in the resources tree.
A resource is expanded unless it is present in the object with a `true` value.

{{"demo": "DefaultCollapsedResources.js", "bg": "inline", "defaultCodeOpen": false}}

### Controlled collapsed resources

Use the `collapsedResources` and `onCollapsedResourcesChange` props to control the collapsed resources:

```tsx
const [collapsedResources, setCollapsedResources] = React.useState<
  Record<string, boolean>
>({});

return (
  <EventCalendar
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
  <EventCalendar
    visibleResources={visibleResources}
    onVisibleResourcesChange={setVisibleResources}
  />
);
```

## Require a resource

Use the `shouldEventRequireResource` prop to require a resource on every event.
Users then can't save an event from the event dialog until they select a resource.

```tsx
<EventCalendar shouldEventRequireResource />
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

The event dialog edits a `resource` string with a single-select picker, and a `resource` array with a multi-select picker.
Saving the event keeps that shape: a cleared string becomes `undefined`, and a cleared array becomes `[]`.

Use the `canHaveMultipleResources` option of the `eventCreation` prop to choose the picker for new events and for events without a resource:

```tsx
<EventCalendar eventCreation={{ canHaveMultipleResources: true }} />
```

Without it, the picker matches the shape of the first `resource` in the `events` prop, and is a multi-select when no event has a `resource`.

## Resource properties

### Color

Use the `eventColor` property to define a resource's color:

{{"demo": "ColorPalettes.js", "bg": "inline", "defaultCodeOpen": false}}

An event takes its color from, in order of priority:

1. The `color` property of the event.
2. The `eventColor` property of its resource, or of the closest parent resource that has one. An event with several resources uses the first one in its `resource` array.
3. The `eventColor` prop of the Event Calendar, `'teal'` by default.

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

See [Drag interactions](/x/react-scheduler/event-calendar/drag-interactions/) for details.

### Read-only

Use the `areEventsReadOnly` property to mark all events of a resource as read-only:

```ts
const resource = {
  // ...other properties
  areEventsReadOnly: true,
};
```

See [Editing—Read-only](/x/react-scheduler/event-calendar/editing/#read-only) for details.

## Store data in custom properties

Use the `resourceModelStructure` prop to define how to read resource properties when your data doesn't match the expected model:

```tsx
const resourceModelStructure = {
  title: {
    getter: (resource) => resource.name,
  },
};

function Calendar() {
  return (
    <EventCalendar
      resources={[{ name: 'Resource 1' /** ... */ }]}
      resourceModelStructure={resourceModelStructure}
    />
  );
}
```

{{"demo": "TitleProperty.js", "bg": "inline", "defaultCodeOpen": false}}
