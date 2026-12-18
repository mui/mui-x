// Checks that the built declarations import only exported subpaths of the workspace packages.
// The workspace `paths` let the declaration emitter write any `src/` path, so TypeScript can't catch it.
import { readdir, readFile } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const packagesDirectory = join(root, 'packages');
const specifierPattern = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(['"])([^'"]+)\1/g;

function matchesExport(exportKeys, subpath) {
  return exportKeys.some((key) => {
    const [prefix, suffix] = key.split('*');
    return suffix === undefined
      ? key === subpath
      : subpath.startsWith(prefix) && subpath.endsWith(suffix);
  });
}

const packageDirectories = await readdir(packagesDirectory);
const builds = (
  await Promise.all(
    packageDirectories.map(async (directory) => {
      const buildDirectory = join(packagesDirectory, directory, 'build');
      const manifest = await readFile(join(buildDirectory, 'package.json'), 'utf8').catch(
        () => null,
      );
      if (!manifest) {
        return null;
      }
      const { name, exports } = JSON.parse(manifest);
      const files = (await readdir(buildDirectory, { recursive: true }))
        .filter((file) => /\.d\.[cm]?ts$/.test(file))
        .map((file) => join(buildDirectory, file));
      // Without an `exports` map, Node.js resolves every subpath.
      return { name, files, exportKeys: exports ? Object.keys(exports) : null };
    }),
  )
).filter(Boolean);
if (builds.length === 0) {
  throw new Error(
    'No built packages found. Build the packages first, for example with `pnpm release:build`.',
  );
}

const exportKeysByName = new Map(builds.map((build) => [build.name, build.exportKeys]));
const files = builds.flatMap((build) => build.files);
const failures = new Set();
await Promise.all(
  files.map(async (file) => {
    const content = await readFile(file, 'utf8');
    for (const [, , specifier] of content.matchAll(specifierPattern)) {
      const parts = specifier.split('/');
      const nameLength = specifier.startsWith('@') ? 2 : 1;
      const exportKeys = exportKeysByName.get(parts.slice(0, nameLength).join('/'));
      const subpath = ['.', ...parts.slice(nameLength)].join('/');
      if (exportKeys && !matchesExport(exportKeys, subpath)) {
        failures.add(`${relative(root, file)}: '${specifier}'`);
      }
    }
  }),
);

if (failures.size > 0) {
  throw new Error(
    `${failures.size} declaration imports use a subpath that the target package doesn't export:\n` +
      `${[...failures].sort().join('\n')}\n` +
      'Add a type annotation that uses a type from an exported entry, so that the emitter can name it.',
  );
}
process.stdout.write(
  `${files.length} declaration files in ${builds.length} packages import only exported subpaths.\n`,
);
