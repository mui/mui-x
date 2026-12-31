import telemetryContext from '../context';
import type { TelemetryContextType } from '../context';
import { isAutomatedBrowser, isRuntimeCI } from './environment';
import { hashString } from './hash-string';
import { getWindowStorageItem, setWindowStorageItem } from './window-storage';

function generateId(length: number): string {
  let result = '';
  const characters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const charactersLength = characters.length;
  let counter = 0;
  while (counter < length) {
    result += characters.charAt(Math.floor(Math.random() * charactersLength));
    counter += 1;
  }
  return result;
}

function pick(obj: any, keys: string[]) {
  return keys.reduce((acc, key) => {
    acc[key] = obj[key];
    return acc;
  }, {} as any);
}

const getBrowserFingerprint =
  typeof window === 'undefined' || process.env.NODE_ENV === 'test'
    ? () => undefined
    : async () => {
        const fingerprintLCKey = 'fingerprint';

        try {
          const existingFingerprint = getWindowStorageItem('localStorage', fingerprintLCKey);
          if (existingFingerprint) {
            return JSON.parse(existingFingerprint);
          }

          const FingerprintJS = await import('@fingerprintjs/fingerprintjs');
          const fp = await FingerprintJS.load({ monitoring: false } as any);
          const fpResult = await fp.get();

          const components: any = { ...fpResult.components };
          delete components.cookiesEnabled;

          const fullHash = FingerprintJS.hashComponents(components);
          const coreHash = FingerprintJS.hashComponents({
            ...pick(components, [
              'fonts',
              'audio',
              'languages',
              'deviceMemory',
              'timezone',
              'sessionStorage',
              'localStorage',
              'indexedDB',
              'openDatabase',
              'platform',
              'canvas',
              'vendor',
              'vendorFlavors',
              'colorGamut',
              'forcedColors',
              'monochrome',
              'contrast',
              'reducedMotion',
              'math',
              'videoCard',
              'architecture',
            ]),
          });

          const result = { fullHash, coreHash };
          setWindowStorageItem('localStorage', fingerprintLCKey, JSON.stringify(result));
          return result;
        } catch {
          return null;
        }
      };

function getAnonymousId(): string {
  const localStorageKey = 'anonymous_id';
  const existingAnonymousId = getWindowStorageItem('localStorage', localStorageKey);
  if (existingAnonymousId) {
    return existingAnonymousId;
  }

  const generated = `anid_${generateId(32)}`;
  if (setWindowStorageItem('localStorage', localStorageKey, generated)) {
    return generated;
  }

  return '';
}

function getSessionId(): string {
  const localStorageKey = 'session_id';
  const existingSessionId = getWindowStorageItem('sessionStorage', localStorageKey);
  if (existingSessionId) {
    return existingSessionId;
  }

  const generated = `sesid_${generateId(32)}`;
  if (setWindowStorageItem('sessionStorage', localStorageKey, generated)) {
    return generated;
  }

  return `sestp_${generateId(32)}`;
}

async function getRuntimePackageHash(): Promise<string | null> {
  // npm/pnpm scripts automatically set npm_package_name
  if (typeof process !== 'undefined' && process.env?.npm_package_name) {
    return hashString(process.env.npm_package_name);
  }

  // Dev servers often serve package.json from project root
  // (works with Vite, webpack-dev-server, and most static dev setups)
  if (typeof window !== 'undefined') {
    // Every event waits for this lookup, so a server that never answers must not block them.
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3000);
    try {
      const res = await fetch('/package.json', { signal: controller.signal });
      if (res.ok) {
        const pkg = await res.json();
        if (pkg.name && typeof pkg.name === 'string') {
          return hashString(pkg.name);
        }
      }
    } catch {
      // Not served by this dev server, skip
    } finally {
      clearTimeout(timeout);
    }
  }

  return null;
}

// Shared by concurrent events, so that none is sent before the package name is resolved.
let runtimePackageHashPromise: Promise<string | null> | undefined;

async function getTelemetryContext(): Promise<TelemetryContextType> {
  telemetryContext.traits.sessionId = getSessionId();
  telemetryContext.traits.isAutomated = isAutomatedBrowser();
  if (isRuntimeCI()) {
    telemetryContext.traits.isCI = true;
  }

  // Initialize the context if it hasn't been initialized yet
  // (e.g. postinstall not run)
  if (!telemetryContext.config.isInitialized) {
    telemetryContext.traits.anonymousId = getAnonymousId();
    telemetryContext.config.isInitialized = true;
  }

  // Always resolve runtimePackageNameHash (individual app name in monorepos)
  if (
    !telemetryContext.traits.runtimePackageNameHash &&
    !telemetryContext.config.runtimePackageNameHashResolved
  ) {
    // Hashing rejects on insecure origins, where `crypto.subtle` is not available.
    runtimePackageHashPromise ??= getRuntimePackageHash().catch(() => null);
    const runtimePackageHash = await runtimePackageHashPromise;
    telemetryContext.config.runtimePackageNameHashResolved = true;
    telemetryContext.traits.runtimePackageNameHash = runtimePackageHash;
    if (runtimePackageHash) {
      // Recompute projectId: repoHash || runtimePackageNameHash || postinstallPackageNameHash || rootPathHash
      telemetryContext.traits.projectId =
        telemetryContext.traits.repoHash ||
        runtimePackageHash ||
        telemetryContext.traits.postinstallPackageNameHash ||
        telemetryContext.traits.rootPathHash ||
        telemetryContext.traits.projectId;
    }
  }

  if (!telemetryContext.traits.fingerprint) {
    telemetryContext.traits.fingerprint = await getBrowserFingerprint();
  }

  return telemetryContext;
}

export { TelemetryContextType, getRuntimePackageHash };
export default getTelemetryContext;
