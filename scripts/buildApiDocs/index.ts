import yargs from 'yargs';
import { hideBin } from 'yargs/helpers';
import { buildApi } from '@mui/internal-api-docs-builder';
import { projectSettings } from './projectSettings';
import { withDocsTypeScriptConfig } from './withDocsTypeScriptConfig';

type CommandOptions = { grep?: string };

async function run(argv: yargs.ArgumentsCamelCase<CommandOptions>) {
  const grep = argv.grep == null ? null : new RegExp(argv.grep);
  const settings = projectSettings.map((project) => ({
    ...project,
    typeScriptProjects: project.typeScriptProjects.map(withDocsTypeScriptConfig),
  }));
  return buildApi(settings, grep);
}

yargs(hideBin(process.argv))
  .command({
    command: '$0',
    describe: 'Generates API documentation for the MUI packages.',
    builder: (command) => {
      return command.option('grep', {
        description:
          'Only generate files for component filenames matching the pattern. The string is treated as a RegExp.',
        type: 'string',
      });
    },
    handler: run,
  })
  .help()
  .strict(true)
  .version(false)
  .parse();
