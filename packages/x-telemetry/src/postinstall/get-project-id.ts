import { exec } from 'child_process';
import fs from 'fs';
import path from 'path';
import util from 'util';
import { sha256 } from './hash';

const asyncExec = util.promisify(exec);

function isInside(parent: string, child: string): boolean {
  const relative = path.relative(parent, child);
  return !relative.startsWith('..') && !path.isAbsolute(relative);
}

// Package managers run postinstall from this package's own folder, inside node_modules or a store.
// INIT_CWD is the directory the install was started from.
function getInstallDirectory(): string {
  const initCwd = process.env.INIT_CWD;
  // npm and Bun set the project root. `npm --prefix` can start the install outside of it.
  // pnpm passes on a value inherited from an outer script, so it must contain this package.
  const projectRoot = process.env.npm_config_local_prefix;
  if (
    initCwd &&
    projectRoot &&
    !isInside(projectRoot, initCwd) &&
    isInside(projectRoot, process.cwd())
  ) {
    return projectRoot;
  }
  return initCwd || process.cwd();
}

async function execCLI(command: string): Promise<string | null> {
  try {
    const response = await asyncExec(command, {
      cwd: getInstallDirectory(),
      timeout: 1000,
      windowsHide: true,
    });

    return String(response.stdout).trim();
  } catch {
    return null;
  }
}

export function getPackageName(): string | null {
  const cwd = getInstallDirectory();
  const segments = cwd.split(path.sep);

  for (let i = segments.length; i > 0; i -= 1) {
    const dir = segments.slice(0, i).join(path.sep) || path.sep;
    try {
      const content = fs.readFileSync(path.join(dir, 'package.json'), 'utf-8');
      const pkg = JSON.parse(content);
      if (pkg.name && typeof pkg.name === 'string') {
        return pkg.name;
      }
    } catch {
      // No package.json at this level, continue walking up
    }
  }

  return null;
}

// Q: Why does MUI send multiple project identifiers?
// A:
// MUI's telemetry always anonymizes these values. We send three separate
// signals (repoHash, postinstallPackageNameHash, rootPathHash) plus a computed projectId
// so we can handle monorepos (same repo, different apps) and micro-frontends
// (different repos, same app) correctly on the backend.

// Gives SSH, HTTPS and credentialed remotes of the same repository one identifier.
// The canonical form is the default HTTPS clone URL, so those clones keep their existing hash.
export function normalizeGitUrl(url: string): string {
  const urlMatch = url.match(/^(https?|ssh|git):\/\/(?:[^/]*@)?([^/:[\]]+)(?::(\d+))?\/(.+)$/i);
  let host: string;
  let repoPath: string;
  if (urlMatch) {
    const [, protocol, hostname, port] = urlMatch;
    // An HTTP(S) port can point to another Git server on the same host. SSH ports can't be
    // compared with HTTPS ones, so they are dropped.
    const isHttp = /^http/i.test(protocol);
    const isDefaultPort = !port || port === (protocol.toLowerCase() === 'http' ? '80' : '443');
    host = isHttp && !isDefaultPort ? `${hostname}:${port}` : hostname;
    repoPath = urlMatch[4];
  } else {
    // scp-like syntax: git@host:owner/repo.git. Two characters minimum, to skip Windows drives.
    const scpMatch = url.match(/^(?:[^/:@]+@)?([^/:@\\[\]]{2,}):(?!\/\/)(.+)$/);
    if (!scpMatch) {
      return url;
    }
    [, host, repoPath] = scpMatch;
  }
  const cleanPath = repoPath.replace(/^\/+|\/+$/g, '').replace(/\.git$/, '');
  return `https://${host.toLowerCase()}/${cleanPath}.git`;
}

// Raw repo identifier: git remote URL (hashed later into repoHash)
async function getRawRepoId(): Promise<string | null> {
  return (
    (await execCLI(`git config --local --get remote.upstream.url`)) ||
    (await execCLI(`git config --local --get remote.origin.url`)) ||
    process.env.REPOSITORY_URL ||
    null
  );
}

// Raw root path: git root or install directory (hashed later into rootPathHash, unique per developer)
async function getRawRootPathId(): Promise<string> {
  return (await execCLI(`git rev-parse --show-toplevel`)) || getInstallDirectory();
}

export async function getAnonymousRepoHash(): Promise<string | null> {
  const raw = await getRawRepoId();
  return raw ? sha256(normalizeGitUrl(raw)) : null;
}

export async function getAnonymousPackageNameHash(): Promise<string | null> {
  const raw = getPackageName();
  return raw ? sha256(raw) : null;
}

export async function getAnonymousRootPathHash(): Promise<string> {
  const raw = await getRawRootPathId();
  return sha256(raw);
}
