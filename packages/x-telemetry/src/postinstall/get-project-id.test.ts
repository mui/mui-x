import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import path from 'path';

const readFileSyncSpy = vi.fn();

vi.mock('fs', () => ({
  default: { readFileSync: readFileSyncSpy },
  readFileSync: readFileSyncSpy,
}));

// Package scripts set INIT_CWD to the directory the test command was started from.
beforeEach(() => {
  vi.stubEnv('INIT_CWD', undefined);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('getPackageName', () => {
  beforeEach(() => {
    readFileSyncSpy.mockReset();
  });

  it('should return the name from the nearest package.json', async () => {
    readFileSyncSpy.mockReturnValueOnce(JSON.stringify({ name: 'my-app' }));

    const { getPackageName } = await import('./get-project-id');
    expect(getPackageName()).toBe('my-app');
  });

  it('should start from the directory the install was started from', async () => {
    const installDir = path.resolve('/work/my-app');
    vi.stubEnv('INIT_CWD', installDir);
    readFileSyncSpy.mockReturnValueOnce(JSON.stringify({ name: 'my-app' }));

    const { getPackageName } = await import('./get-project-id');
    expect(getPackageName()).toBe('my-app');
    expect(readFileSyncSpy).toHaveBeenCalledWith(path.join(installDir, 'package.json'), 'utf-8');
  });

  it('should walk up directories if cwd has no package.json', async () => {
    const cwd = process.cwd();
    const parent = path.dirname(cwd);

    readFileSyncSpy
      .mockImplementationOnce(() => {
        throw new Error('ENOENT');
      })
      .mockReturnValueOnce(JSON.stringify({ name: 'parent-app' }));

    const { getPackageName } = await import('./get-project-id');
    expect(getPackageName()).toBe('parent-app');
    expect(readFileSyncSpy).toHaveBeenCalledWith(path.join(cwd, 'package.json'), 'utf-8');
    expect(readFileSyncSpy).toHaveBeenCalledWith(path.join(parent, 'package.json'), 'utf-8');
  });

  it('should skip package.json without a name field', async () => {
    readFileSyncSpy
      .mockReturnValueOnce(JSON.stringify({ version: '1.0.0' }))
      .mockReturnValueOnce(JSON.stringify({ name: 'root-app' }));

    const { getPackageName } = await import('./get-project-id');
    expect(getPackageName()).toBe('root-app');
  });

  it('should return null if no package.json is found', async () => {
    readFileSyncSpy.mockImplementation(() => {
      throw new Error('ENOENT');
    });

    const { getPackageName } = await import('./get-project-id');
    expect(getPackageName()).toBeNull();
  });
});

describe('normalizeGitUrl', () => {
  it.each([
    'https://github.com/Org/repo.git',
    'https://github.com/Org/repo',
    'https://github.com/Org/repo/',
    'https://user:p@ss@GitHub.com/Org/repo.git',
    'git@github.com:Org/repo.git',
    'github.com:Org/repo',
    'ssh://git@github.com/Org/repo.git',
    'ssh://git@github.com:22/Org/repo.git',
    'git://github.com/Org/repo.git',
  ])('should normalize %s', async (url) => {
    const { normalizeGitUrl } = await import('./get-project-id');
    expect(normalizeGitUrl(url)).toBe('https://github.com/Org/repo.git');
  });

  it.each([
    '/srv/git/repo.git',
    '../repo',
    'file:///srv/git/repo.git',
    'C:\\git\\repo',
    'C:/git/repo',
  ])('should keep the local remote %s', async (url) => {
    const { normalizeGitUrl } = await import('./get-project-id');
    expect(normalizeGitUrl(url)).toBe(url);
  });
});

describe('getAnonymousRepoHash', () => {
  it('should return a valid SHA-256 hex string or null', async () => {
    const { getAnonymousRepoHash } = await import('./get-project-id');
    const result = await getAnonymousRepoHash();

    // null when git is not available, SHA-256 hex string otherwise
    expect(result === null || /^[a-f0-9]{64}$/.test(result)).toBe(true);
  });
});

describe('getAnonymousPackageNameHash', () => {
  beforeEach(() => {
    readFileSyncSpy.mockReset();
  });

  it('should return a SHA-256 hex string when package.json has a name', async () => {
    readFileSyncSpy.mockReturnValueOnce(JSON.stringify({ name: 'my-app' }));

    const { getAnonymousPackageNameHash } = await import('./get-project-id');
    const result = await getAnonymousPackageNameHash();

    expect(result).toMatch(/^[a-f0-9]{64}$/);
  });

  it('should return null when no package.json name is found', async () => {
    readFileSyncSpy.mockImplementation(() => {
      throw new Error('ENOENT');
    });

    const { getAnonymousPackageNameHash } = await import('./get-project-id');
    const result = await getAnonymousPackageNameHash();

    expect(result).toBeNull();
  });
});

describe('getAnonymousRootPathHash', () => {
  it('should return a valid SHA-256 hex string', async () => {
    const { getAnonymousRootPathHash } = await import('./get-project-id');
    const result = await getAnonymousRootPathHash();

    // Always resolves (git root or cwd)
    expect(result).toMatch(/^[a-f0-9]{64}$/);
  });
});
