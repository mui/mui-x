export interface TelemetryEventContext {
  licenseKey?: string;
  xLicenseClientVersion?: string;
}

export interface TelemetryEvent {
  eventName: string;
  payload: Record<string, any>;
  context: TelemetryEventContext;
  /** When set, the event is sent once per browser session and UTC day for this key. */
  sessionKey?: string;
}
