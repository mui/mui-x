import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, it } from 'vitest';
import { buildPreviewRoutes } from './buildPreviewRoutes.mjs';

it('resolves exported pages, demo entry points and their fragments', ({ onTestFinished }) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'preview-routes-'));
  onTestFinished(() => fs.rmSync(root, { recursive: true, force: true }));
  const write = (file, contents = '') => {
    const target = path.join(root, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, contents);
  };
  const markdown = 'docs/data/charts/hooks/use-axes.md';
  const overview = 'docs/data/charts/overview/overview.md';
  const folder = 'docs/data/charts/hooks/demos/keyboard-navigation';
  const route = '/x/react-charts/hooks/use-axes/';
  function page(file, source, url, html = '') {
    write(
      `docs/pages/x/react-charts/${file}.js`,
      `import * as pageProps from '${source}?muiMarkdown';`,
    );
    write(`export${url}index.html`, html);
  }
  page('index', overview, '/x/react-charts/');
  page('overview', overview, '/x/react-charts/overview/');
  page(
    'hooks/use-axes',
    markdown,
    route,
    '<div id="KeyboardNavigation.tsx"></div><div id="Axis.tsx"></div><div id="Axis.tsx"></div>',
  );
  write(overview);
  write(
    markdown,
    '{{"demo": "Axis.js"}}\n{{"component": "file://./demos/keyboard-navigation/index.ts"}}',
  );
  write('docs/data/charts/hooks/Axis.js');
  write('docs/data/charts/hooks/Axis.tsx');
  write(`${folder}/index.ts`, "import KeyboardNavigation from './KeyboardNavigation';");
  write(`${folder}/KeyboardNavigation.tsx`);
  write(`${folder}/client.ts`);

  const routes = buildPreviewRoutes(root, path.join(root, 'export'));
  expect(routes[overview]).toBe('/x/react-charts/');
  expect(routes[markdown]).toBe(route);
  expect(routes['docs/data/charts/hooks/Axis.tsx']).toBe(route);
  for (const file of ['KeyboardNavigation.tsx', 'index.ts', 'client.ts']) {
    expect(routes[`${folder}/${file}`]).toBe(`${route}#KeyboardNavigation.tsx`);
  }
});
