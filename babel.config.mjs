import getBaseConfig from '@mui/internal-code-infra/babel-config';
import generateReleaseInfo from './scripts/generateReleaseInfo.mjs';

/** @type {babel.ConfigFunction} */
export default function getBabelConfig(api) {
  const baseConfig = getBaseConfig(api);

  if (process.env.NODE_ENV === 'production' && !process.env.TEST_BUILD) {
    baseConfig.plugins.push([
      'babel-plugin-react-remove-properties',
      { properties: ['data-testid'] },
    ]);
  }

  if (process.env.NODE_ENV === 'production' && process.env.BABEL_ENV) {
    baseConfig.plugins.push([
      'babel-plugin-transform-replace-expressions',
      {
        replace: [
          ["'__RELEASE_INFO__'", JSON.stringify(generateReleaseInfo())],
          ['__ALLOW_TEST_LICENSES__', 'false'],
        ],
      },
    ]);
  }

  // Babel 8 deprecates the plugin's `loose` option in favour of the four assumptions it used to
  // set. `objectRestNoSymbols` and `setSpreadProperties` already come from the base config.
  baseConfig.plugins.unshift('@babel/plugin-transform-object-rest-spread');
  baseConfig.assumptions.ignoreFunctionLength = true;
  baseConfig.assumptions.pureGetters = true;

  return baseConfig;
}
