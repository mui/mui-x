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

    // Both demo renderers emit anchors in the static HTML. Use an actual ID, including
    // its original case and extension. Entry points and helpers link to the same demo.
    const candidates = sources
      .map((file) => path.posix.basename(file))
      .filter((file) => /\.(tsx|jsx|js)$/.test(file));
    candidates.sort((a, b) => Number(b.endsWith('.tsx')) - Number(a.endsWith('.tsx')));
    const names = anchorId === undefined ? candidates : [anchorId];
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
    const { importedFiles } = ts.preProcessFile(fs.readFileSync(path.join(root, file), 'utf8'));
    for (const { fileName } of importedFiles) {
      const [specifier] = fileName.split('?');
      const source = specifier.startsWith('.')
        ? path.posix.join(path.posix.dirname(file), specifier)
        : specifier;
      if (!source.startsWith('docs/data/') || routes.has(source)) {
        continue;
      }
      if (/\.mdx?$/.test(source)) {
        routes.set(source, route);
        const html = fs.readFileSync(htmlFile, 'utf8');
        for (const [demo, hash] of getDemoTargets(root, source, html)) {
          // Prefer the page containing the demo to another page reusing it.
          const owners = demo.startsWith(`${path.posix.dirname(source)}/`) ? routes : sharedDemos;
          if (!owners.has(demo)) {
            owners.set(demo, route + hash);
          }
        }
      } else {
        const candidates = path.posix.extname(source)
          ? [source]
          : scriptExtensions.map((ext) => source + ext);
        for (const candidate of candidates) {
          if (fs.existsSync(path.join(root, candidate)) && !routes.has(candidate)) {
            routes.set(candidate, route);
          }
        }
      }
    }
  }
  return Object.fromEntries([...sharedDemos, ...routes]);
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
