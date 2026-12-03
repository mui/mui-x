/* eslint-disable no-console */
// Stages the generated llms markdown docs of a product (see `pnpm docs:llms:build`) into the
// `published-docs/` folder of the package being built, so that they get shipped in its `docs/` folder.
// Usage (from a package's prebuild script): node ../../scripts/stagePublishedDocs.mjs <product>
// Pro and premium packages pass `--pointer` to only stage a README that points to the docs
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
    path.join(STAGE_DIR, 'README.md'),
    `# ${name} documentation

The documentation for this package, including its Pro and Premium features, ships with
\`${communityPackage}\`, which this package depends on. Start from its index:

- \`${communityPackage}/docs/react-${product}/index.md\`: all guides and API pages, by topic.
- \`${communityPackage}/docs/api/${product}/\`: API reference for every component, including the Pro and Premium ones.

\`${communityPackage}\` isn't always installed at the top level of \`node_modules\` (for example with pnpm).
To find its location, run this from your project:

\`\`\`bash
node -p "path.dirname(require.resolve('${communityPackage}/package.json', { paths: [path.dirname(require.resolve('${name}/package.json'))] }))"
\`\`\`

The same docs are online at https://mui.com/x/react-${product}/llms.txt.
`,
  );
  console.log(`[stage-docs] Staged a README pointing to the ${communityPackage} docs.`);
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

let count = 0;
for await (const entry of fs.glob(patterns, { cwd: DOCS_DIR })) {
  const src = path.join(DOCS_DIR, entry);
  const dst = path.join(STAGE_DIR, entry);
  await fs.mkdir(path.dirname(dst), { recursive: true });
  await fs.copyFile(src, dst);
  count += 1;
}

if (count === 0) {
  throw new Error(
    `MUI X: No markdown files found for "${product}" in docs/public/x/.\n` +
      'The package would be published without its docs.\n' +
      'Run "pnpm docs:llms:build" first.',
  );
}

console.log(`[stage-docs] Staged ${count} markdown files into published-docs/.`);
