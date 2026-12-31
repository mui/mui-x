import type { TelemetryContextType } from '../context';
import { getTelemetryEnvConfigValue } from './config';
import type { TelemetryEvent } from '../types';
import { fetchWithRetry } from './fetcher';

const sendMuiXTelemetryRetries = 3;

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

    const eventPayload = {
      ...event,
      context: {
        ...telemetryContext.traits,
        ...event.context,
        xTelemetryClientVersion: process.env.MUI_VERSION ?? '<dev>',
        xTelemetryNodeEnv: process.env.NODE_ENV ?? '<unknown>',
      },
    };

    if (getTelemetryEnvConfigValue('DEBUG')) {
      console.log('[mui-x-telemetry] event', JSON.stringify(eventPayload, null, 2));
      return;
    }

    // TODO: batch events and send them in a single request when there will be more
    await fetchWithRetry(
      'https://x-telemetry.mui.com/v3/telemetry/record',
      {
        method: 'POST',
        // No custom headers: a string body defaults to `text/plain`, which avoids a CORS preflight.
        body: JSON.stringify([eventPayload]),
      },
      sendMuiXTelemetryRetries,
    );
  } catch (_) {
    console.log('[mui-x-telemetry] error', _);
  }
}

export default sendMuiXTelemetryEvent;
