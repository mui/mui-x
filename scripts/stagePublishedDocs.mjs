/* eslint-disable no-console */
// Stages the generated llms markdown docs of a product (see `pnpm docs:llms:build`) into the
// `published-docs/` folder of the package being built, so that they get shipped in its `docs/` folder.
// Usage (from a package's prebuild script): node ../../scripts/stagePublishedDocs.mjs <product>
// Pro and premium packages pass `--pointer` to only stage an index.md that points to the docs
// shipped in the community package (`@mui/x-<product>`), which they depend on.
import fs from 'node:fs/promises';
import path from 'node:path';
import { getWorkspaceRoot } from './utils.mjs';

const product = process.argv[2];
if (!product) {
  throw new Error(
    'MUI X: Missing product argument for stagePublishedDocs.mjs.\n' +
      'The script cannot determine which docs to stage without it.\n' +
      'Pass the product name, for example: node ../../scripts/stagePublishedDocs.mjs charts',
  );
}

const PACKAGE_ROOT = process.cwd();
const DOCS_DIR = path.join(getWorkspaceRoot(), 'docs/public/x');
const STAGE_DIR = path.join(PACKAGE_ROOT, 'published-docs');

// Always clean up, so stale docs from a previous run never end up in a regular build.
await fs.rm(STAGE_DIR, { recursive: true, force: true });

if (!process.env.MUI_PUBLISH_DOCS) {
  console.log('[stage-docs] MUI_PUBLISH_DOCS not set, skipping docs staging.');
  process.exit(0);
}

if (process.argv.includes('--pointer')) {
  const { name } = JSON.parse(await fs.readFile(path.join(PACKAGE_ROOT, 'package.json'), 'utf8'));
  const communityPackage = `@mui/x-${product}`;
  await fs.mkdir(STAGE_DIR, { recursive: true });
  await fs.writeFile(
    path.join(STAGE_DIR, 'index.md'),
    `# ${name} docs

The docs for this package ship with its dependency \`${communityPackage}\`.
Start at \`${communityPackage}/docs/index.md\`, or online at https://mui.com/x/react-${product}/llms.txt.
`,
  );
  console.log(`[stage-docs] Staged an index.md pointing to the ${communityPackage} docs.`);
  process.exit(0);
}

// Migration guides don't always use the product name, e.g. `migration-pickers-v8`.
const MIGRATION_PREFIXES = { 'date-pickers': 'pickers' };
const migrationPrefix = MIGRATION_PREFIXES[product] ?? product;

const patterns = [
  `react-${product}/**/*.md`,
  `api/${product}/**/*.md`,
  `api/${product}.md`,
  `migration/migration-${migrationPrefix}-*.md`,
];

// The package index (`x/react-<product>.md`, links relative to `x/`) is the entry point of the shipped docs.
const indexSrc = path.join(DOCS_DIR, `react-${product}.md`);
try {
  await fs.access(indexSrc);
} catch {
  throw new Error(
    `MUI X: No docs found for "${product}" in docs/public/x/ (missing react-${product}.md).\n` +
      'The package would be published without its docs.\n' +
      'Run "pnpm docs:llms:build" first.',
  );
}
await fs.mkdir(STAGE_DIR, { recursive: true });
await fs.copyFile(indexSrc, path.join(STAGE_DIR, 'index.md'));

let count = 1;
for await (const entry of fs.glob(patterns, { cwd: DOCS_DIR })) {
  const dst = path.join(STAGE_DIR, entry);
  await fs.mkdir(path.dirname(dst), { recursive: true });
  await fs.copyFile(path.join(DOCS_DIR, entry), dst);
  count += 1;
}

console.log(`[stage-docs] Staged ${count} markdown files into published-docs/.`);
