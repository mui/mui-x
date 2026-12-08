import * as path from 'path';
import fs from 'node:fs';
import { exec } from 'child_process';
import traverse from '@babel/traverse';
import * as prettier from 'prettier';
import * as babel from '@babel/core';
import * as babelTypes from '@babel/types';
import type { ArgumentsCamelCase } from 'yargs';
import yargs from 'yargs';
import { hideBin } from 'yargs/helpers';
import { Octokit } from '@octokit/rest';
import { retry } from '@octokit/plugin-retry';
import localeNames from './localeNames';
import {
  SOURCE_CODE_REPO as DOCS_SOURCE_CODE_REPO,
  SOURCE_GITHUB_BRANCH as DOCS_SOURCE_GITHUB_BRANCH,
} from '../docs/constants';
import { resolvePrettierConfigPath } from '../docs/scripts/utils';

const MyOctokit = Octokit.plugin(retry);

const GIT_ORGANIZATION = 'mui';
const GIT_REPO = 'mui-x';
// https://github.com/mui/mui-x/issues/3211
const L10N_ISSUE_ID = 3211;
const SOURCE_CODE_REPO = `https://github.com/${GIT_ORGANIZATION}/${GIT_REPO}`;

const packagesWithL10n = [
  {
    key: 'data-grid',
    reportName: '🧑‍💼 DataGrid, DataGridPro, DataGridPremium',
    constantsRelativePath: 'packages/x-data-grid/src/constants/localeTextConstants.ts',
    localesRelativePath: 'packages/x-data-grid/src/locales',
    documentationReportPath: 'docs/data/data-grid/localization/data.json',
  },
  {
    key: 'pickers',
    reportName: '📅🕒 Date and Time Pickers',
    constantsRelativePath: 'packages/x-date-pickers/src/locales/enUS.ts',
    localesRelativePath: 'packages/x-date-pickers/src/locales',
    documentationReportPath: 'docs/data/date-pickers/localization/data.json',
  },
  {
    key: 'charts',
    reportName: '📊 Charts',
    constantsRelativePath: 'packages/x-charts/src/locales/enUS.ts',
    localesRelativePath: 'packages/x-charts/src/locales',
    documentationReportPath: 'docs/data/charts/localization/data.json',
  },
  {
    key: 'scheduler',
    reportName: '📅 Scheduler',
    constantsRelativePath: 'packages/x-scheduler/src/locales/enUS.ts',
    localesRelativePath: 'packages/x-scheduler/src/locales',
    documentationReportPath: 'docs/data/scheduler/localization/data.json',
    objectNames: ['Dialog', 'Event', 'Calendar', 'Timeline'],
  },
];

const BABEL_PLUGINS = [require.resolve('@babel/plugin-syntax-typescript')];

type Translations = Record<string, babelTypes.Node>;

type TranslationsByGroup = Record<string, Translations>;

function git(args: any) {
  return new Promise((resolve, reject) => {
    exec(`git ${args}`, (err, stdout) => {
      if (err) {
        reject(err);
      } else {
        resolve(stdout.trim());
      }
    });
  });
}

function plugin(existingTranslations: Translations): babel.PluginObject {
  return {
    visitor: {
      VariableDeclarator: {
        enter(visitorPath) {
          const { node } = visitorPath;

          if (!babelTypes.isIdentifier(node.id)) {
            visitorPath.skip();
            return;
          }

          // Test if the variable name follows the pattern xxXXGrid or xxXXPickers
          if (!/[a-z]{2}[A-Z]{2}|[a-z]{2}(Grid|Pickers|LocalText)/.test(node.id.name)) {
            visitorPath.skip();
            return;
          }

          // Mark this node as the one to replace later
          (node as any).found = true;

          // The translations can also be the object that an arrow function returns, for example `(formatNumber) => ({ ... })`
          const translationsObject = babelTypes.isArrowFunctionExpression(node.init)
            ? node.init.body
            : node.init;

          if (!babelTypes.isObjectExpression(translationsObject)) {
            visitorPath.skip();
            return;
          }

          translationsObject.properties.forEach((property) => {
            if (
              !babelTypes.isObjectProperty(property) ||
              !(babelTypes.isIdentifier(property.key) || babelTypes.isStringLiteral(property.key))
            ) {
              return;
            }
            // The stringLiteral keys are wrapped into `'` such that we can distinguish them from identifiers.
            const key = babelTypes.isIdentifier(property.key)
              ? (property.key as babelTypes.Identifier).name
              : `'${(property.key as babelTypes.StringLiteral).value}'`;
            existingTranslations[key] = property.value;
          });
        },
        exit(visitorPath) {
          const { node } = visitorPath;

          if (!(node as any).found) {
            visitorPath.skip();
            return;
          }

          const init = visitorPath.get('init');
          if (init.isArrowFunctionExpression()) {
            // The parentheses keep the injected object from being read as the function body
            init
              .get('body')
              .replaceWith(babelTypes.parenthesizedExpression(babelTypes.identifier('_REPLACE_')));
          } else {
            init.replaceWith(babelTypes.identifier('_REPLACE_'));
          }
        },
      },
    },
  };
}

function extractTranslations(translationsPath: string): [TranslationsByGroup, Translations] {
  const file = fs.readFileSync(translationsPath, 'utf-8');
  const ast = babel.parseSync(file, {
    plugins: BABEL_PLUGINS,
    configFile: false,
  });

  const translations: Translations = {};
  const translationsByGroup: TranslationsByGroup = {};

  traverse(ast!, {
    VariableDeclarator(visitorPath) {
      const { node } = visitorPath;

      if (!node.init || !babelTypes.isObjectExpression(node.init)) {
        visitorPath.skip();
        return;
      }

      let group = 'No group';

      node.init.properties.forEach((property) => {
        if (!babelTypes.isObjectProperty(property)) {
          return;
        }

        const key =
          (property.key as babelTypes.Identifier).name ||
          `'${(property.key as babelTypes.StringLiteral).value}'`;

        // Ignore translations for Core components, for example MuiTablePagination
        if (key.startsWith('Mui')) {
          return;
        }

        if (Array.isArray(property.leadingComments) && property.leadingComments.length > 0) {
          group = property.leadingComments[0].value.trim();
        }

        if (!translationsByGroup[group]) {
          translationsByGroup[group] = {};
        }

        translationsByGroup[group][key] = property.value;
        translations[key] = property.value;
      });
    },
  });

  return [translationsByGroup, translations];
}

function findLocales(localesDirectory: string, constantsPath: string) {
  const items = fs.readdirSync(localesDirectory);
  const locales: any[] = [];
  const localeRegex = /^[a-z]{2}[A-Z]{2}|^[a-z]{2}(?=.ts)/;

  items.forEach((item) => {
    const match = item.match(localeRegex);
    if (!match) {
      return;
    }

    const localePath = path.resolve(localesDirectory, item);
    if (fs.lstatSync(localePath).isDirectory()) {
      return;
    }
    const code = match[0] || match[1];
    if (constantsPath !== localePath) {
      // Ignore the locale used as a reference
      locales.push([localePath, code]);
    }
  });

  return locales;
}

// A word with letters from two of these alphabets is almost always a lookalike typo,
// for example a Latin "A" in a Cyrillic word.
const LOOKALIKE_SCRIPTS = ['Latin', 'Cyrillic', 'Greek'].map((name) => ({
  name,
  regex: new RegExp(`\\p{Script=${name}}`, 'u'),
}));

function findMixedScriptWords(localePath: string, workspaceRoot: string) {
  const relativePath = path.relative(workspaceRoot, localePath);
  const lines = fs.readFileSync(localePath, 'utf-8').split('\n');

  return lines.flatMap((line, index) => {
    const words: string[] = line.match(/[\p{L}\p{M}]+/gu) ?? [];

    return words.flatMap((word) => {
      const scripts = LOOKALIKE_SCRIPTS.map(({ name, regex }) => ({
        name,
        letters: Array.from(word).filter((letter) => regex.test(letter)),
      })).filter(({ letters }) => letters.length > 0);

      if (scripts.length < 2) {
        return [];
      }

      // The alphabet with the fewest letters in the word is the typo.
      const [typo] = scripts.sort((a, b) => a.letters.length - b.letters.length);
      const codePoints = typo.letters
        .map((letter) => `U+${letter.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}`)
        .join(', ');

      return [`${relativePath}:${index + 1} "${word}" has ${typo.name} ${codePoints}`];
    });
  });
}

function extractAndReplaceTranslations(localePath: string) {
  const translations: Translations = {};
  const file = fs.readFileSync(localePath, 'utf-8');
  const { code } = babel.transformSync(file, {
    plugins: [...BABEL_PLUGINS, plugin(translations)],
    configFile: false,
    retainLines: true,
  })!;
  return { translations, transformedCode: code };
}

function injectTranslations(
  code: string,
  existingTranslations: Translations,
  baseTranslations: TranslationsByGroup,
) {
  const lines: string[] = [];
  const astBuilder = babel.template(`const _ = %%value%%;`);

  Object.entries(baseTranslations).forEach(([group, translations]) => {
    lines.push(`\n\n// ${group}`);

    Object.entries(translations).forEach(([key, value]) => {
      const valueToTransform =
        existingTranslations[key] || existingTranslations[`'${key}'`] || value;
      const isKeyStringLiteral = !existingTranslations[key] && existingTranslations[`'${key}'`];
      const ast = astBuilder({ value: valueToTransform }) as babelTypes.Statement;
      const result = babel.transformFromAstSync(babelTypes.program([ast]), undefined, {
        plugins: BABEL_PLUGINS,
        configFile: false,
      });

      const valueAsCode = result!.code!.replace(/^const _ = (.*);/gs, '$1');
      const comment = !existingTranslations[key] && !existingTranslations[`'${key}'`] ? '// ' : '';
      const content = `${isKeyStringLiteral ? `'${key}'` : key}: ${valueAsCode},`;

      lines.push(...content.split('\n').map((line) => `${comment}${line}`));
    });
  });

  return code.replace('_REPLACE_', `{\n${lines.join('\n')}\n}`);
}

// ISO 3166-1 alpha-2
function countryToFlag(isoCode: string) {
  return typeof String.fromCodePoint !== 'undefined' && isoCode
    ? isoCode
        .toUpperCase()
        .replace(/./g, (char) => String.fromCodePoint(char.charCodeAt(0) + 127397))
    : isoCode;
}

function getLanguageTag(importName: string) {
  return importName.length > 2
    ? `${importName.slice(0, 2).toLowerCase()}-${importName.slice(2).toUpperCase()}`
    : importName;
}

interface MissingKey {
  currentLineContent: string;
  lineIndex: number;
}

interface MissingTranslations {
  [localeCode: string]: {
    [packageCode: string]: {
      path: string;
      missingKeys: MissingKey[];
    };
  };
}

async function generateReport(missingTranslations: MissingTranslations) {
  const lastCommitRef = await git('log -n 1 --pretty="format:%H"');
  const lines: string[] = [];
  Object.entries(missingTranslations).forEach(([languageCode, infoPerPackage]) => {
    const languageTag = getLanguageTag(languageCode);
    const flag = countryToFlag(languageCode.slice(2));
    lines.push('', flag ? `### ${flag} ${languageTag}` : `### ${languageTag}`);

    packagesWithL10n.forEach(({ key: packageKey, reportName, localesRelativePath }) => {
      const info = infoPerPackage[packageKey];

      lines.push('<details>');

      const fileName = `${languageCode.slice(0, 2).toLowerCase()}${languageCode
        .slice(2)
        .toUpperCase()}.ts`;
      const filePath = `${localesRelativePath}/${fileName}`;
      if (!info) {
        lines.push(` <summary>${reportName}: file to create</summary>`);
        lines.push('');
        lines.push(` > Add file \`${filePath}\` to start contributing to this locale.`);
      } else if (info.missingKeys.length === 0) {
        lines.push(` <summary>${reportName} (Done ✅)</summary>`);
        lines.push('');
        lines.push(` > This locale has been completed by the community 🚀`);
        lines.push(
          ` > You can still look for typo fix or improvements in [the translation file](${SOURCE_CODE_REPO}/blob/${lastCommitRef}/${filePath}) 🕵`,
        );
      } else {
        lines.push(` <summary>${reportName} (${info.missingKeys.length} remaining)</summary>`);
        lines.push('');
        info.missingKeys.forEach((missingKey) => {
          const permalink = `${SOURCE_CODE_REPO}/blob/${lastCommitRef}/${info.path}#L${missingKey.lineIndex}`;
          let lineContent = missingKey.currentLineContent;

          if (lineContent[lineContent.length - 1] === ',') {
            lineContent = lineContent.slice(0, lineContent.length - 1);
          }
          lines.push(` - [ \`\` ${lineContent} \`\`](${permalink})`);
        });
      }

      lines.push('</details>');
    });
  });
  return lines.join('\n');
}

type DocumentationReportItem = {
  languageTag: string;
  importName: string;
  localeName: string;
  missingKeysCount: number;
  totalKeysCount: number;
  githubLink: string;
};
const generateDocReport = async (
  missingTranslations: MissingTranslations,
  baseTranslationsNumber: TranslationsNumber,
) => {
  const workspaceRoot = path.resolve(__dirname, '../');

  packagesWithL10n.forEach(async ({ key: packageKey, documentationReportPath }) => {
    const documentationReport: DocumentationReportItem[] = [];
    Object.entries(missingTranslations).forEach(([importName, infoPerPackage]) => {
      const info = infoPerPackage[packageKey];
      if (info == null) {
        return;
      }

      const languageTag = getLanguageTag(importName);
      const localeName = localeNames[languageTag as keyof typeof localeNames];

      if (localeName === undefined) {
        throw new Error(
          [
            `locale tag ${languageTag} is not associated to a locale name.`,
            'If this tag is correct, add its name to the file `scripts/localeNames.js`',
          ].join('\n'),
        );
      }
      documentationReport.push({
        languageTag,
        importName,
        localeName,
        missingKeysCount: infoPerPackage[packageKey].missingKeys.length,
        totalKeysCount: baseTranslationsNumber[packageKey],
        githubLink: `${DOCS_SOURCE_CODE_REPO}/blob/${DOCS_SOURCE_GITHUB_BRANCH}/${info.path}`,
      });
    });

    await fs.writeFileSync(
      path.join(workspaceRoot, documentationReportPath),
      `${JSON.stringify(
        documentationReport.sort((a, b) => a.localeName.localeCompare(b.localeName)),
        null,
        2,
      )}\n`,
    );
  });
};

async function updateIssue(githubToken: string, newMessage: string) {
  // Initialize the API client
  const octokit = new MyOctokit({
    auth: githubToken,
  });

  const requestBody = `You can check below all of the localization files that contain at least one missing translation. If you are a fluent speaker of any of these languages, feel free to submit a pull request. Any help is welcome to make the X components to reach new cultures.

Run \`pnpm l10n --report\` to update the list below ⬇️

${newMessage}
`;
  await octokit
    .request('PATCH /repos/{owner}/{repo}/issues/{issue_number}', {
      owner: GIT_ORGANIZATION,
      repo: GIT_REPO,
      issue_number: L10N_ISSUE_ID,
      body: requestBody,
    })
    .catch((error) => {
      if (error.request.request.retryCount) {
        console.error(`request failed after ${error.request.request.retryCount} retries`);
      }
      console.error(error);
    });
}

// --- Multi-object locale file support (e.g., Scheduler) ---

/**
 * Extract translations from the English source file, grouped by which object variable they belong to.
 * For example, keys in `enUSDialog` go to index 0, `enUSCalendar` to index 1, etc.
 */
function extractTranslationsByObject(
  translationsPath: string,
  objectNames: string[],
): [TranslationsByGroup[], Translations] {
  const file = fs.readFileSync(translationsPath, 'utf-8');
  const ast = babel.parseSync(file, {
    plugins: BABEL_PLUGINS,
    configFile: false,
  });

  const translations: Translations = {};
  const translationsByObjectGroup: TranslationsByGroup[] = objectNames.map(() => ({}));

  traverse(ast!, {
    VariableDeclarator(visitorPath) {
      const { node } = visitorPath;

      if (!node.init || !babelTypes.isObjectExpression(node.init)) {
        visitorPath.skip();
        return;
      }

      if (!babelTypes.isIdentifier(node.id)) {
        visitorPath.skip();
        return;
      }

      // Determine which object this variable belongs to
      const objectIndex = objectNames.findIndex((suffix) =>
        (node.id as babelTypes.Identifier).name.endsWith(suffix),
      );
      if (objectIndex === -1) {
        visitorPath.skip();
        return;
      }

      let group = 'No group';

      node.init.properties.forEach((property) => {
        if (!babelTypes.isObjectProperty(property)) {
          return;
        }

        const key =
          (property.key as babelTypes.Identifier).name ||
          `'${(property.key as babelTypes.StringLiteral).value}'`;

        if (key.startsWith('Mui')) {
          return;
        }

        if (Array.isArray(property.leadingComments) && property.leadingComments.length > 0) {
          group = property.leadingComments[0].value.trim();
        }

        if (!translationsByObjectGroup[objectIndex][group]) {
          translationsByObjectGroup[objectIndex][group] = {};
        }

        translationsByObjectGroup[objectIndex][group][key] = property.value;
        translations[key] = property.value;
      });
    },
  });

  return [translationsByObjectGroup, translations];
}

/**
 * Extract existing translations from a multi-object locale file, grouped by object.
 */
function extractMultiObjectTranslations(
  localePath: string,
  objectNames: string[],
): { translationsByObject: Translations[]; allTranslations: Translations } {
  const file = fs.readFileSync(localePath, 'utf-8');
  const ast = babel.parseSync(file, {
    plugins: BABEL_PLUGINS,
    configFile: false,
  });

  const allTranslations: Translations = {};
  const translationsByObject: Translations[] = objectNames.map(() => ({}));

  traverse(ast!, {
    VariableDeclarator(visitorPath) {
      const { node } = visitorPath;

      if (!node.init || !babelTypes.isObjectExpression(node.init)) {
        visitorPath.skip();
        return;
      }

      if (!babelTypes.isIdentifier(node.id)) {
        visitorPath.skip();
        return;
      }

      const objectIndex = objectNames.findIndex((suffix) =>
        (node.id as babelTypes.Identifier).name.endsWith(suffix),
      );
      if (objectIndex === -1) {
        visitorPath.skip();
        return;
      }

      node.init.properties.forEach((property) => {
        if (
          !babelTypes.isObjectProperty(property) ||
          !(babelTypes.isIdentifier(property.key) || babelTypes.isStringLiteral(property.key))
        ) {
          return;
        }

        const key = babelTypes.isIdentifier(property.key)
          ? property.key.name
          : `'${property.key.value}'`;

        translationsByObject[objectIndex][key] = property.value;
        allTranslations[key] = property.value;
      });
    },
  });

  return { translationsByObject, allTranslations };
}

/**
 * Build a single translation object content (the part inside `{ ... }`).
 */
function buildObjectContent(
  existingTranslations: Translations,
  baseTranslationsByGroup: TranslationsByGroup,
): string {
  const lines: string[] = [];

  Object.entries(baseTranslationsByGroup).forEach(([group, groupTranslations]) => {
    lines.push(`\n\n// ${group}`);

    Object.entries(groupTranslations).forEach(([key, value]) => {
      const valueToTransform =
        existingTranslations[key] || existingTranslations[`'${key}'`] || value;
      const isKeyStringLiteral = !existingTranslations[key] && existingTranslations[`'${key}'`];
      const ast = babel.template(`const _ = %%value%%;`)({
        value: valueToTransform,
      }) as babelTypes.Statement;
      const result = babel.transformFromAstSync(babelTypes.program([ast]), undefined, {
        plugins: BABEL_PLUGINS,
        configFile: false,
      });

      const valueAsCode = result!.code!.replace(/^const _ = (.*);/gs, '$1');
      const comment = !existingTranslations[key] && !existingTranslations[`'${key}'`] ? '// ' : '';
      const content = `${isKeyStringLiteral ? `'${key}'` : key}: ${valueAsCode},`;

      lines.push(...content.split('\n').map((line) => `${comment}${line}`));
    });
  });

  return `{${lines.join('\n')}\n}`;
}

/**
 * Sync a multi-object locale file by replacing each translation object's content
 * while preserving the file's imports, types, and export structure.
 */
function syncMultiObjectLocaleFile(
  localePath: string,
  objectNames: string[],
  baseTranslationsByObject: TranslationsByGroup[],
  existingTranslationsByObject: Translations[],
): string {
  let source = fs.readFileSync(localePath, 'utf-8');
  const ast = babel.parseSync(source, {
    plugins: BABEL_PLUGINS,
    configFile: false,
  });

  const replacements: { start: number; end: number; content: string }[] = [];

  traverse(ast!, {
    VariableDeclarator(visitorPath) {
      const { node } = visitorPath;
      if (!babelTypes.isIdentifier(node.id) || !babelTypes.isObjectExpression(node.init)) {
        return;
      }

      const objectIndex = objectNames.findIndex((suffix) =>
        (node.id as babelTypes.Identifier).name.endsWith(suffix),
      );
      if (objectIndex === -1) {
        return;
      }

      const content = buildObjectContent(
        existingTranslationsByObject[objectIndex],
        baseTranslationsByObject[objectIndex],
      );

      replacements.push({
        start: node.init.start!,
        end: node.init.end!,
        content,
      });
    },
  });

  // Apply replacements in reverse order to preserve positions
  replacements.sort((a, b) => b.start - a.start);
  for (const { start, end, content } of replacements) {
    source = source.slice(0, start) + content + source.slice(end);
  }

  return source;
}

interface HandlerArgv {
  report: boolean;
  githubToken?: string;
}

type TranslationsNumber = Record<string, number>;

async function run(argv: ArgumentsCamelCase<HandlerArgv>) {
  const { report, githubToken } = argv;
  const workspaceRoot = path.resolve(__dirname, '../');

  const missingTranslations: MissingTranslations = {};
  const baseTranslationsNumber: TranslationsNumber = {};

  const mixedScriptWords = packagesWithL10n.flatMap((packageInfo) =>
    findLocales(
      path.resolve(workspaceRoot, packageInfo.localesRelativePath),
      path.join(workspaceRoot, packageInfo.constantsRelativePath),
    ).flatMap(([localePath]) => findMixedScriptWords(localePath, workspaceRoot)),
  );

  if (mixedScriptWords.length > 0) {
    console.error(
      [
        'MUI X: Some translations mix letters from different alphabets in one word:',
        ...mixedScriptWords.map((entry) => `  ${entry}`),
        'Screen readers, search, and spell check read these words wrong.',
        'Replace each listed letter with the lookalike letter from the alphabet of the locale.',
      ].join('\n'),
    );
    process.exit(1);
  }

  await Promise.all(
    packagesWithL10n.map(async (packageInfo) => {
      const constantsPath = path.join(workspaceRoot, packageInfo.constantsRelativePath);
      const localesDirectory = path.resolve(workspaceRoot, packageInfo.localesRelativePath);
      const locales = findLocales(localesDirectory, constantsPath);

      if (packageInfo.objectNames) {
        // Multi-object locale files (e.g., packages with translations split across multiple objects)
        const [baseTranslationsByObject, baseTranslations] = extractTranslationsByObject(
          constantsPath,
          packageInfo.objectNames,
        );

        baseTranslationsNumber[packageInfo.key] = Object.keys(baseTranslations).length;

        await Promise.all(
          locales.map(async ([localePath, localeCode]) => {
            const {
              translationsByObject: existingByObject,
              allTranslations: existingTranslations,
            } = extractMultiObjectTranslations(localePath, packageInfo.objectNames!);

            const codeWithNewTranslations = syncMultiObjectLocaleFile(
              localePath,
              packageInfo.objectNames!,
              baseTranslationsByObject,
              existingByObject,
            );

            const prettierConfigPath = await resolvePrettierConfigPath();
            const prettierConfig = await prettier.resolveConfig(localePath, {
              config: prettierConfigPath,
            });

            const prettifiedCode = await prettier.format(codeWithNewTranslations, {
              ...prettierConfig,
              filepath: localePath,
            });

            // Track missing translations
            if (!missingTranslations[localeCode]) {
              missingTranslations[localeCode] = {};
            }
            if (!missingTranslations[localeCode][packageInfo.key]) {
              missingTranslations[localeCode][packageInfo.key] = {
                // prettier-ignore
                path: localePath
                  .replace(workspaceRoot, '').slice(1)
                  .split(path.sep).join('/'),
                missingKeys: [],
              };
            }
            const lines = codeWithNewTranslations.split('\n');
            Object.entries(baseTranslations).forEach(([key]) => {
              if (!existingTranslations[key] && !existingTranslations[`'${key}'`]) {
                const location = lines.findIndex(
                  (line) =>
                    line.trim().startsWith(`// ${key}:`) || line.trim().startsWith(`// '${key}':`),
                );
                if (location >= 0) {
                  missingTranslations[localeCode][packageInfo.key].missingKeys.push({
                    currentLineContent: lines[location].trim().slice(3),
                    lineIndex: location + 1,
                  });
                }
              }
            });

            if (!report) {
              fs.writeFileSync(localePath, prettifiedCode);
              // eslint-disable-next-line no-console
              console.log(`Wrote ${localeCode} locale.`);
            }
          }),
        );
      } else {
        // Single-object locale files (data-grid, pickers, charts)
        const [baseTranslationsByGroup, baseTranslations] = extractTranslations(constantsPath);

        baseTranslationsNumber[packageInfo.key] = Object.keys(baseTranslations).length;

        await Promise.all(
          locales.map(async ([localePath, localeCode]) => {
            const { translations: existingTranslations, transformedCode } =
              extractAndReplaceTranslations(localePath);

            if (!transformedCode || Object.keys(existingTranslations).length === 0) {
              return;
            }

            const codeWithNewTranslations = injectTranslations(
              transformedCode,
              existingTranslations,
              baseTranslationsByGroup,
            );

            const prettierConfigPath = await resolvePrettierConfigPath();
            const prettierConfig = await prettier.resolveConfig(localePath, {
              config: prettierConfigPath,
            });

            const prettifiedCode = await prettier.format(codeWithNewTranslations, {
              ...prettierConfig,
              filepath: localePath,
            });

            // We always set the `locations` to [] such that we can differentiate translation completed from un-existing translations
            if (!missingTranslations[localeCode]) {
              missingTranslations[localeCode] = {};
            }
            if (!missingTranslations[localeCode][packageInfo.key]) {
              missingTranslations[localeCode][packageInfo.key] = {
                // prettier-ignore
                path: localePath
                  .replace(workspaceRoot, '').slice(1) // Remove leading slash
                  .split(path.sep).join('/'), // Ensure the path is using forward slashes even on Windows machines
                missingKeys: [],
              };
            }
            const lines = codeWithNewTranslations.split('\n');
            Object.entries(baseTranslations).forEach(([key]) => {
              if (!existingTranslations[key] && !existingTranslations[`'${key}'`]) {
                const location = lines.findIndex(
                  (line) =>
                    line.trim().startsWith(`// ${key}:`) || line.trim().startsWith(`// '${key}':`),
                );
                // Ignore when both the translation and the placeholder are missing
                if (location >= 0) {
                  missingTranslations[localeCode][packageInfo.key].missingKeys.push({
                    currentLineContent: lines[location].trim().slice(3),
                    lineIndex: location + 1,
                  });
                }
              }
            });

            if (!report) {
              fs.writeFileSync(localePath, prettifiedCode);
              // eslint-disable-next-line no-console
              console.log(`Wrote ${localeCode} locale.`);
            }
          }),
        );
      }
    }),
  );

  await generateDocReport(missingTranslations, baseTranslationsNumber);

  if (report) {
    const newMessage = await generateReport(missingTranslations);
    if (githubToken) {
      await updateIssue(githubToken, newMessage);
    } else {
      // eslint-disable-next-line no-console
      console.log(newMessage);
    }
  }

  process.exit(0);
}

yargs(hideBin(process.argv))
  .command({
    command: '$0',
    describe: 'Syncs translation files.',
    builder: (command) => {
      return command
        .option('report', {
          describe: "Don't write any file but generates a report with the missing translations.",
          type: 'boolean',
          default: false,
        })
        .option('githubToken', {
          default: process.env.GITHUB_TOKEN,
          describe:
            'The personal access token to use for authenticating with GitHub. Needs public_repo permissions.',
          type: 'string',
        });
    },
    handler: run,
  })
  .help()
  .strict(true)
  .version(false)
  .parse();
