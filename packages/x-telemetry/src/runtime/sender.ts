import type { TelemetryContextType } from '../context';
import { getTelemetryEnvConfigValue } from './config';
import type { TelemetryEvent } from '../types';
import { fetchWithRetry } from './fetcher';
import { getWindowStorageItem, setWindowStorageItem } from './window-storage';

const sendMuiXTelemetryRetries = 3;

// Keeps concurrent calls from sending the same event twice.
const pendingSessionKeys = new Set<string>();

function shouldSendTelemetry(telemetryContext: TelemetryContextType): boolean {
  // Disable reporting in SSR / Node.js
  if (typeof window === 'undefined') {
    return false;
  }

  // Priority to the config (e.g. in code, env)
  const envIsCollecting = getTelemetryEnvConfigValue('IS_COLLECTING');
  if (typeof envIsCollecting === 'boolean') {
    return envIsCollecting;
  }

  // Disable collection of the telemetry in CI builds,
  // as it not related to development process
  if (telemetryContext.traits.isCI) {
    return false;
  }

  // Enabled by default
  return true;
}

async function sendMuiXTelemetryEvent(event: TelemetryEvent | null) {
  try {
    // Disable collection of the telemetry
    // in production environment
    if (process.env.NODE_ENV === 'production') {
      return;
    }

    // Check eligibility using base context (no runtime resolution / fetch)
    // so disabled telemetry doesn't trigger fetch('/package.json')
    const { default: baseTelemetryContext } = await import('../context');
    if (!event || !shouldSendTelemetry(baseTelemetryContext)) {
      return;
    }

    const { default: getTelemetryContext } = await import('./get-context');
    const telemetryContext = await getTelemetryContext();

    const { sessionKey, ...eventData } = event;
    const eventPayload = {
      ...eventData,
      context: {
        ...telemetryContext.traits,
        ...event.context,
      },
    };

    if (getTelemetryEnvConfigValue('DEBUG')) {
      console.log('[mui-x-telemetry] event', JSON.stringify(eventPayload, null, 2));
      return;
    }

    const sentStorageKey = sessionKey && `sent_${event.eventName}_${sessionKey}`;
    // Comparing the day keeps long-lived tabs in the daily activity counts.
    const today = new Date().toISOString().slice(0, 10);
    if (sentStorageKey) {
      if (
        pendingSessionKeys.has(sentStorageKey) ||
        getWindowStorageItem('sessionStorage', sentStorageKey) === today
      ) {
        return;
      }
      pendingSessionKeys.add(sentStorageKey);
    }

    try {
      // TODO: batch events and send them in a single request when there will be more
      await fetchWithRetry(
        'https://x-telemetry.mui.com/v2/telemetry/record',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Telemetry-Client-Version': process.env.MUI_VERSION ?? '<dev>',
            'X-Telemetry-Node-Env': process.env.NODE_ENV ?? '<unknown>',
          },
          body: JSON.stringify([eventPayload]),
        },
        sendMuiXTelemetryRetries,
      );
      if (sentStorageKey) {
        // Marked only after the request succeeds, so a reload during it sends again.
        setWindowStorageItem('sessionStorage', sentStorageKey, today);
      }
    } finally {
      if (sentStorageKey) {
        pendingSessionKeys.delete(sentStorageKey);
      }
    }
  } catch (_) {
    console.log('[mui-x-telemetry] error', _);
  }
}

export default sendMuiXTelemetryEvent;
