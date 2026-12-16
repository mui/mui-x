import type { ConfigAPI, InputOptions } from '@babel/core';

// Syntax only: `@mui/internal-api-docs-builder` parses components and conformance tests with the
// root Babel config, and without it `pnpm docs:api` drops `forwardsRefTo` and `themeDefaultProps`.
// Hazard: the extension matters. `code-infra build` picks a `babel.config.js` or `babel.config.mjs`
// over its built-in config and fails, because `package.json` sets the error codes. With `.js`, `.cjs`
// or `.json`, `eslint-plugin-compat` stops reporting the ES APIs that our browsers don't support.
export default function getBabelConfig(api: ConfigAPI): InputOptions {
  api.cache.forever();

  return {
    plugins: [
      () => ({
        name: 'syntax-typescript',
        manipulateOptions(options, parserOptions) {
          parserOptions.plugins.push('typescript');
          if (!options.filename?.endsWith('.ts')) {
            parserOptions.plugins.push('jsx');
          }
        },
      }),
    ],
  };
}
