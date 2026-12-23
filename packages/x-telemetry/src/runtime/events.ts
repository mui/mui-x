import type { TelemetryEventContext } from '../types';

const noop = () => null;

const muiXTelemetryEvents = {
  licenseVerification:
    process.env.NODE_ENV === 'production'
      ? noop
      : (
          context: TelemetryEventContext,
          payload: {
            packageReleaseInfo: string;
            packageName: string;
            licenseStatus?: string;
          },
        ) => ({
          eventName: 'licenseVerification',
          payload,
          context,
          sessionKey: JSON.stringify([payload.packageName, context.licenseKey]),
        }),
};

export default muiXTelemetryEvents;
