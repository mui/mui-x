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
import { dataSourceFeature } from '@mui/x-scheduler-premium/data-source';
import { EventTimelinePremium } from '@mui/x-scheduler-premium/event-timeline-premium';
import type { EventTimelinePremiumActions } from '@mui/x-scheduler-premium/event-timeline-premium';
import type { EventTimelinePremiumPreset } from '@mui/x-scheduler-internals-premium/models';
import {
  resources as allResources,
  defaultVisibleDate,
  dataSource,
  failingDataSource,
} from './fakeServer';

const features = { dataSource: dataSourceFeature };

const resources = allResources.slice(0, 5);

const presetOptions: { value: EventTimelinePremiumPreset; label: string }[] = [
  { value: 'dayAndMonth', label: 'Days' },
  { value: 'dayAndWeek', label: 'Weeks' },
];

const presets = presetOptions.map((option) => option.value);

export default function ErrorHandling() {
  const [failRequests, setFailRequests] = React.useState(false);
  const [preset, setPreset] =
    React.useState<EventTimelinePremiumPreset>('dayAndMonth');
  const [visibleDate, setVisibleDate] = React.useState<Date>(defaultVisibleDate);
  const actionsRef = React.useRef<EventTimelinePremiumActions>(null);

  const handlePresetChange = (event: SelectChangeEvent) => {
    setPreset(event.target.value as EventTimelinePremiumPreset);
  };

  return (
    <Stack spacing={2} sx={{ width: '100%' }}>
      <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
        <FormControlLabel
          control={
            <Switch
              checked={failRequests}
              onChange={(event) => setFailRequests(event.target.checked)}
            />
          }
          label="Fail requests"
        />
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <IconButton onClick={() => actionsRef.current?.goToPreviousVisibleDate()}>
            <ChevronLeftIcon />
          </IconButton>
          <IconButton onClick={() => actionsRef.current?.goToNextVisibleDate()}>
            <ChevronRightIcon />
          </IconButton>
          <Select value={preset} onChange={handlePresetChange} size="small">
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
          features={features}
          actionsRef={actionsRef}
          dataSource={failRequests ? failingDataSource : dataSource}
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
