import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parse } from 'node-html-parser';
import ts from 'typescript';

const scriptExtensions = ['.js', '.jsx', '.ts', '.tsx'];

// Keep repository paths (also used as GitHub filenames) in POSIX form.
function filesIn(root, pattern) {
  return fs.globSync(pattern, { cwd: root }).map((file) => file.split(path.sep).join('/'));
}

// List the files in docs/data that `file` imports.
function importedDataFiles(root, file) {
  const { importedFiles } = ts.preProcessFile(fs.readFileSync(path.join(root, file), 'utf8'));
  return importedFiles.flatMap(({ fileName }) => {
    const [specifier] = fileName.split('?');
    const source = specifier.startsWith('.')
      ? path.posix.join(path.posix.dirname(file), specifier)
      : specifier;
    if (!source.startsWith('docs/data/')) {
      return [];
    }
    return [source, ...scriptExtensions.map((ext) => source + ext)].filter((candidate) =>
      fs.statSync(path.join(root, candidate), { throwIfNoEntry: false })?.isFile(),
    );
  });
}

function getDemoTargets(root, markdown, html) {
  const targets = new Map();
  const contents = fs.readFileSync(path.join(root, markdown), 'utf8');
  const directives = contents.matchAll(/^\{(\{\s*"(?:demo|component)"\s*:.*\})\}\s*$/gm);
  const idCounts = new Map();
  for (const { id } of parse(html).querySelectorAll('[id]')) {
    idCounts.set(id, (idCounts.get(id) ?? 0) + 1);
  }
  for (const [, directive] of directives) {
    const { demo, component, anchorId } = JSON.parse(directive);
    let files;
    let sources;
    if (typeof demo === 'string') {
      const base = path.posix.join(path.posix.dirname(markdown), demo.replace(/\.jsx?$/, ''));
      files = scriptExtensions
        .map((ext) => base + ext)
        .filter((file) => fs.existsSync(path.join(root, file)));
      sources = files;
    } else if (component?.startsWith('file://./') || component?.startsWith('file://../')) {
      const entry = path.posix.join(
        path.posix.dirname(markdown),
        component.slice('file://'.length),
      );
      if (!entry.startsWith('docs/data/')) {
        continue;
      }
      if (!/\/demos\/.*\/index\.[jt]sx?$/.test(entry)) {
        targets.set(entry, '');
        continue;
      }
      const dir = path.posix.dirname(entry);
      files = filesIn(path.join(root, dir), '**/*.{js,jsx,ts,tsx,json,css}').map(
        (file) => `${dir}/${file}`,
      );
      const { importedFiles } = ts.preProcessFile(fs.readFileSync(path.join(root, entry), 'utf8'));
      const imports = new Set(importedFiles.map(({ fileName }) => path.posix.join(dir, fileName)));
      sources = files.filter(
        (file) => imports.has(file) || imports.has(file.replace(/\.[jt]sx?$/, '')),
      );
    } else {
      continue;
    }

    // Both demo renderers give each demo an anchor with its file name and no extension.
    // Source anchors (`#Name.tsx`) need the toolbar, and they open the code panel.
    const names =
      anchorId === undefined
        ? sources
            .filter((file) => /\.(tsx|jsx|js)$/.test(file))
            .map((file) => path.posix.basename(file).replace(/\.[jt]sx?$/, ''))
        : [anchorId];
    const id = names.find((name) => idCounts.get(name) === 1);
    for (const file of files) {
      targets.set(file, id ? `#${encodeURIComponent(id)}` : '');
    }
  }
  return targets;
}

export function buildPreviewRoutes(root, exportDir) {
  const routes = new Map();
  const sharedDemos = new Map();
  const pages = filesIn(root, 'docs/pages/x/**/*.{js,jsx,ts,tsx}').map((file) => ({
    file,
    route: `/${file
      .slice('docs/pages/'.length)
      .replace(/\.[jt]sx?$/, '')
      .replace(/\/index$/, '')}/`,
  }));
  // Some Markdown backs both a product index and an /overview/ alias. Visit the shorter route first.
  pages.sort((a, b) => a.route.length - b.route.length || a.route.localeCompare(b.route));
  for (const { file, route } of pages) {
    const htmlFile = path.join(exportDir, route, 'index.html');
    if (!fs.existsSync(htmlFile)) {
      continue;
    }
    routes.set(file, route);
    for (const source of importedDataFiles(root, file)) {
      if (routes.has(source)) {
        continue;
      }
      routes.set(source, route);
      if (/\.mdx?$/.test(source)) {
        const html = fs.readFileSync(htmlFile, 'utf8');
        for (const [demo, hash] of getDemoTargets(root, source, html)) {
          // Prefer the page containing the demo to another page reusing it.
          const owners = demo.startsWith(`${path.posix.dirname(source)}/`) ? routes : sharedDemos;
          if (!owners.has(demo)) {
            owners.set(demo, route + hash);
          }
        }
      }
    }
  }
  for (const [demo, target] of sharedDemos) {
    if (!routes.has(demo)) {
      routes.set(demo, target);
    }
  }
  // Helpers and data files link to the first demo that imports them.
  // The loop also visits the entries that it adds, so nested imports resolve too.
  for (const [file, target] of routes) {
    if (!file.startsWith('docs/data/') || !/\.[jt]sx?$/.test(file)) {
      continue;
    }
    for (const source of importedDataFiles(root, file)) {
      if (!routes.has(source)) {
        routes.set(source, target);
      }
    }
  }
  // Other files link to the page of the only Markdown file in their folder.
  const folders = Map.groupBy(filesIn(root, 'docs/data/**/*.md'), (file) =>
    path.posix.dirname(file),
  );
  for (const file of filesIn(root, 'docs/data/**/*.*')) {
    const markdown = folders.get(path.posix.dirname(file)) ?? [];
    if (!routes.has(file) && markdown.length === 1 && routes.has(markdown[0])) {
      routes.set(file, routes.get(markdown[0]));
    }
  }
  return Object.fromEntries(routes);
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href &&
  process.env.CONTEXT === 'deploy-preview'
) {
  const root = path.resolve(import.meta.dirname, '../..');
  const exportDir = path.join(root, 'docs/export');
  const routes = buildPreviewRoutes(root, exportDir);
  fs.writeFileSync(
    path.join(exportDir, 'x/preview-routes.json'),
    JSON.stringify({ commit: process.env.COMMIT_REF, routes }),
  );
}
