import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, it } from 'vitest';
import { buildPreviewRoutes } from './buildPreviewRoutes.mjs';

it('resolves exported pages, demos, their helpers and fragments', ({ onTestFinished }) => {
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
    [
      '<div id="KeyboardNavigation"></div><div id="KeyboardNavigation.tsx"></div>',
      '<div id="Axis"></div><div id="Axis"></div>',
      // A demo with `hideToolbar` has no source anchors.
      '<div id="BarGap"></div>',
    ].join(''),
  );
  write(overview);
  write(
    markdown,
    [
      '{{"demo": "Axis.js"}}',
      '{{"demo": "BarGap.js", "hideToolbar": true}}',
      '{{"component": "file://./demos/keyboard-navigation/index.ts"}}',
    ].join('\n'),
  );
  write('docs/data/charts/hooks/Axis.js');
  write('docs/data/charts/hooks/Axis.tsx');
  write('docs/data/charts/hooks/BarGap.tsx', "import { series } from './barGapData';");
  write(
    'docs/data/charts/hooks/barGapData.ts',
    "import values from 'docs/data/charts/dataset/values.json';",
  );
  write('docs/data/charts/dataset/values.json');
  write('docs/data/charts/hooks/notes.ts');
  write(`${folder}/index.ts`, "import KeyboardNavigation from './KeyboardNavigation';");
  write(`${folder}/KeyboardNavigation.tsx`);
  write(`${folder}/client.ts`);

  const routes = buildPreviewRoutes(root, path.join(root, 'export'));
  expect(routes[overview]).toBe('/x/react-charts/');
  expect(routes[markdown]).toBe(route);
  expect(routes['docs/data/charts/hooks/Axis.tsx']).toBe(route);
  for (const file of ['KeyboardNavigation.tsx', 'index.ts', 'client.ts']) {
    expect(routes[`${folder}/${file}`]).toBe(`${route}#KeyboardNavigation`);
  }
  // Helpers link to the demo that imports them, other files to the page in their folder.
  for (const file of ['hooks/BarGap.tsx', 'hooks/barGapData.ts', 'dataset/values.json']) {
    expect(routes[`docs/data/charts/${file}`]).toBe(`${route}#BarGap`);
  }
  expect(routes['docs/data/charts/hooks/notes.ts']).toBe(route);
});
