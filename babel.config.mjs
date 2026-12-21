import getBaseConfig from '@mui/internal-code-infra/babel-config';
import generateReleaseInfo from './scripts/generateReleaseInfo.mjs';

/** @type {babel.ConfigFunction} */
export default function getBabelConfig(api) {
  const baseConfig = getBaseConfig(api);

  if (process.env.NODE_ENV === 'production' && process.env.BABEL_ENV) {
    baseConfig.plugins.push([
      'babel-plugin-search-and-replace',
      { rules: [{ search: '__RELEASE_INFO__', replace: generateReleaseInfo() }] },
    ]);
  }

  return baseConfig;
}
