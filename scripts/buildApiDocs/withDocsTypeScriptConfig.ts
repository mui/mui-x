import * as ts from 'typescript';

// Docs and PropTypes run before packages are built. Resolve sibling packages from source
// with tsconfig.json, but keep the build's file list so we don't load every package's tests.
export function withDocsTypeScriptConfig<T extends { rootPath: string }>(project: T) {
  const { fileNames, errors } = ts.parseJsonConfigFileContent(
    { extends: './tsconfig.build.json' },
    ts.sys,
    project.rootPath,
  );
  if (errors.length > 0) {
    throw new Error(ts.flattenDiagnosticMessageText(errors[0].messageText, '\n'));
  }

  return {
    tsConfigPath: '../../scripts/buildApiDocs/tsconfig.docs.json',
    files: fileNames,
    ...project,
  };
}
