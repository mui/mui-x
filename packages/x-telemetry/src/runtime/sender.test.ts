import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import { isJSDOM } from 'test/utils/skipIf';
import type * as MuiXTelemetry from '@mui/x-telemetry';
import telemetryContext from '../context';
import type * as ConfigModule from './config';

vi.mock('../context', () => ({
  default: {
    config: { isInitialized: true, runtimePackageNameHashResolved: true },
    traits: {
      machineId: 'test-machine-id',
      projectId: 'test-project-id',
      runtimePackageNameHash: 'test-runtime-hash',
      sessionId: 'test-session-id',
      anonymousId: 'test-anonymous-id',
      isCI: false,
      isDocker: false,
    },
  },
}));

// `isolate: false` shares the module registry, so `./sender` and the `./get-context` it
// imports may be cached bound to another file's `vi.mock('../context')`.
beforeEach(() => {
  vi.resetModules();
});

const testEvent = {
  eventName: 'test.event',
  payload: { foo: 'bar' },
  context: {},
};

describe.runIf(isJSDOM)('Telemetry: sendMuiXTelemetryEvent', () => {
  let fetchSpy: ReturnType<typeof vi.fn>;
  // Imported after the reset: `./config` caches env in module scope, so a reference held
  // across the reset is not the one `./sender` reads.
  let muiXTelemetrySettings: typeof MuiXTelemetry.muiXTelemetrySettings;
  let getTelemetryEnvConfig: typeof ConfigModule.getTelemetryEnvConfig;

  beforeEach(async () => {
    ({ muiXTelemetrySettings } = await import('@mui/x-telemetry'));
    ({ getTelemetryEnvConfig } = await import('./config'));
    vi.stubEnv('NODE_ENV', 'development');
    // Our own CI sets it.
    vi.stubEnv('CI', undefined);
    fetchSpy = vi.fn().mockResolvedValue(new Response('ok', { status: 200 }));
    vi.stubGlobal('fetch', fetchSpy);
    // The shared test setup disables telemetry.
    vi.stubGlobal('__MUI_X_TELEMETRY_DISABLED__', undefined);
    telemetryContext.traits.isCI = false;
    telemetryContext.traits.runtimePackageNameHash = 'test-runtime-hash';
    telemetryContext.config.runtimePackageNameHashResolved = true;
    // Reset env config cache
    getTelemetryEnvConfig(true);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    muiXTelemetrySettings.enableTelemetry();
    getTelemetryEnvConfig(true);
  });

  it('should send telemetry by default', async () => {
    const { default: sendMuiXTelemetryEvent } = await import('./sender');
    await sendMuiXTelemetryEvent(testEvent);

    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('should not send telemetry in production', async () => {
    vi.stubEnv('NODE_ENV', 'production');

    const { default: sendMuiXTelemetryEvent } = await import('./sender');
    await sendMuiXTelemetryEvent(testEvent);

    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('should not send telemetry when event is null', async () => {
    const { default: sendMuiXTelemetryEvent } = await import('./sender');
    await sendMuiXTelemetryEvent(null);

    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('should not send telemetry in CI environments', async () => {
    telemetryContext.traits.isCI = true;

    const { default: sendMuiXTelemetryEvent } = await import('./sender');
    await sendMuiXTelemetryEvent(testEvent);

    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('should not send telemetry in CI when the postinstall script did not run', async () => {
    telemetryContext.traits.isCI = undefined;
    vi.stubEnv('CI', 'true');

    const { default: sendMuiXTelemetryEvent } = await import('./sender');
    await sendMuiXTelemetryEvent(testEvent);

    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('should report CI and automated browsers when explicitly enabled', async () => {
    muiXTelemetrySettings.enableTelemetry();
    vi.stubEnv('CI', 'true');
    vi.stubGlobal('navigator', { webdriver: true });

    const { default: sendMuiXTelemetryEvent } = await import('./sender');
    await sendMuiXTelemetryEvent(testEvent);

    const [{ context }] = JSON.parse(fetchSpy.mock.calls[0][1].body);
    expect(context).toMatchObject({ isCI: true, isAutomated: true });
  });

  it('should send telemetry when CI is explicitly set to false', async () => {
    vi.stubEnv('CI', 'false');

    const { default: sendMuiXTelemetryEvent } = await import('./sender');
    await sendMuiXTelemetryEvent(testEvent);

    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('should not send telemetry when opted out via env var', async () => {
    vi.stubEnv('MUI_X_TELEMETRY_DISABLED', '1');
    getTelemetryEnvConfig(true);

    const { default: sendMuiXTelemetryEvent } = await import('./sender');
    await sendMuiXTelemetryEvent(testEvent);

    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('should not send telemetry when opted out via settings', async () => {
    muiXTelemetrySettings.disableTelemetry();

    const { default: sendMuiXTelemetryEvent } = await import('./sender');
    await sendMuiXTelemetryEvent(testEvent);

    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('should send telemetry when explicitly enabled via settings', async () => {
    muiXTelemetrySettings.enableTelemetry();

    const { default: sendMuiXTelemetryEvent } = await import('./sender');
    await sendMuiXTelemetryEvent(testEvent);

    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('should not call fetch("/package.json") when telemetry is disabled', async () => {
    // Reset runtime resolution flag so it would try to fetch if not gated
    telemetryContext.config.runtimePackageNameHashResolved = false;
    telemetryContext.traits.runtimePackageNameHash = null;
    muiXTelemetrySettings.disableTelemetry();

    const { default: sendMuiXTelemetryEvent } = await import('./sender');
    await sendMuiXTelemetryEvent(testEvent);

    // Neither the package.json fetch nor the telemetry POST should happen
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('should not call fetch("/package.json") in CI', async () => {
    telemetryContext.config.runtimePackageNameHashResolved = false;
    telemetryContext.traits.runtimePackageNameHash = null;
    telemetryContext.traits.isCI = true;

    const { default: sendMuiXTelemetryEvent } = await import('./sender');
    await sendMuiXTelemetryEvent(testEvent);

    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('should send correct payload to the telemetry endpoint', async () => {
    const { default: sendMuiXTelemetryEvent } = await import('./sender');
    await sendMuiXTelemetryEvent(testEvent);

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, options] = fetchSpy.mock.calls[0];
    expect(url).toBe('https://x-telemetry.mui.com/v2/telemetry/record');
    expect(options.method).toBe('POST');

    const body = JSON.parse(options.body);
    expect(body[0].eventName).toBe('test.event');
    expect(body[0].payload).toEqual({ foo: 'bar' });
  });
});
