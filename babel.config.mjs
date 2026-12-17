import getBaseConfig from '@mui/internal-code-infra/babel-config';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import generateReleaseInfo from './scripts/generateReleaseInfo.mjs';

const dirname = path.dirname(fileURLToPath(import.meta.url));
const errorCodesPath = path.resolve(dirname, './docs/public/static/error-codes.json');

// `code-infra build` only uses its built-in config when this file is absent, and then refuses
// `code-infra.build.error-codes`, so error minification has to be configured here.
/** @type {babel.ConfigFunction} */
export default function getBabelConfig(api) {
  const baseConfig = getBaseConfig(api);

  baseConfig.plugins.push([
    '@mui/internal-babel-plugin-minify-errors',
    {
      detection: 'opt-out',
      errorCodesPath,
      outExtension: process.env.MUI_OUT_FILE_EXTENSION ?? undefined,
    },
  ]);

  if (process.env.NODE_ENV === 'production' && process.env.BABEL_ENV) {
    baseConfig.plugins.push([
      'babel-plugin-search-and-replace',
      { rules: [{ search: '__RELEASE_INFO__', replace: generateReleaseInfo() }] },
    ]);
  }

  return baseConfig;
}
