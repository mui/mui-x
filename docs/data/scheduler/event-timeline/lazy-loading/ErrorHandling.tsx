import * as React from 'react';
import Stack from '@mui/material/Stack';
import IconButton from '@mui/material/IconButton';
import type { SelectChangeEvent } from '@mui/material/Select';
import Select from '@mui/material/Select';
import MenuItem from '@mui/material/MenuItem';
import FormControlLabel from '@mui/material/FormControlLabel';
import Switch from '@mui/material/Switch';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import type {
  EventTimelinePremiumPreset,
  SchedulerEvent,
} from '@mui/x-scheduler-premium/models';
import { EventTimelinePremium } from '@mui/x-scheduler-premium/event-timeline-premium';
import { useEventTimelinePremiumApiRef } from '@mui/x-scheduler-premium/use-event-timeline-premium-api-ref';
import {
  resources as allResources,
  defaultVisibleDate,
  getEvents,
  persistEvents,
} from './fakeServer';

const resources = allResources.slice(0, 5);

const presetOptions: { value: EventTimelinePremiumPreset; label: string }[] = [
  { value: 'dayAndMonth', label: 'Days' },
  { value: 'dayAndWeek', label: 'Weeks' },
];

const presets = presetOptions.map((option) => option.value);

export default function ErrorHandling() {
  const [preset, setPreset] =
    React.useState<EventTimelinePremiumPreset>('dayAndMonth');
  const [visibleDate, setVisibleDate] = React.useState<Date>(defaultVisibleDate);
  const apiRef = useEventTimelinePremiumApiRef();
  const failRequestsRef = React.useRef(false);

  // The Event Timeline keeps the data source it mounts with, so it reads the switch through a ref.
  const dataSource = React.useMemo(
    () => ({
      getEvents: (start: Date, end: Date): Promise<SchedulerEvent[]> => {
        if (failRequestsRef.current) {
          return new Promise((_resolve, reject) => {
            setTimeout(() => reject(new Error('Error fetching data')), 500);
          });
        }
        return getEvents(start, end);
      },
      persistEvents,
    }),
    [],
  );

  const handleFailRequestsChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    failRequestsRef.current = event.target.checked;
  };

  const handlePresetChange = (event: SelectChangeEvent) => {
    setPreset(event.target.value as EventTimelinePremiumPreset);
  };

  return (
    <Stack spacing={2} sx={{ width: '100%' }}>
      <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
        <FormControlLabel
          control={<Switch onChange={handleFailRequestsChange} />}
          label="Fail requests"
        />
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <IconButton
            aria-label="Previous range"
            onClick={(event) => apiRef.current?.goToPreviousVisibleDate(event)}
          >
            <ChevronLeftIcon />
          </IconButton>
          <IconButton
            aria-label="Next range"
            onClick={(event) => apiRef.current?.goToNextVisibleDate(event)}
          >
            <ChevronRightIcon />
          </IconButton>
          <Select
            value={preset}
            onChange={handlePresetChange}
            size="small"
            inputProps={{ 'aria-label': 'Preset' }}
          >
            {presetOptions.map(({ value, label }) => (
              <MenuItem key={value} value={value}>
                {label}
              </MenuItem>
            ))}
          </Select>
        </Stack>
      </Stack>
      <div style={{ height: '500px', width: '100%', overflow: 'auto' }}>
        <EventTimelinePremium
          apiRef={apiRef}
          dataSource={dataSource}
          resources={resources}
          resourceColumnLabel="Theater"
          presets={presets}
          preset={preset}
          onPresetChange={setPreset}
          visibleDate={visibleDate}
          onVisibleDateChange={setVisibleDate}
        />
      </div>
    </Stack>
  );
}
