import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { DocsTools, Logger } from '@mui/x-agent-tools';
import { buildDocsHandler } from './handler';
import { waitFor } from './wait-for';

type FetchDocsTool = DocsTools['fetchDocsTool'];
type UseMuiDocsTool = NonNullable<Awaited<DocsTools['useMuiDocsReady']>>;

/** Register `fetchDocs` (no catalog needed), so it's in the initial tools list before `connect`. */
export function registerFetchDocsTool(
  server: McpServer,
  tool: FetchDocsTool,
  logger: Logger,
): void {
  server.registerTool(
    tool.name,
    { description: tool.description, inputSchema: tool.inputSchema.shape },
    buildDocsHandler(tool, logger),
  );
}

// How long startup waits for the package list, so the first tools/list usually includes it.
const LIST_WAIT_MS = 3000;

// How long a call waits for the list, so it answers before MCP's 60s client timeout.
const CALL_WAIT_MS = 20000;

const NEXT_STEPS = `
      2. Analyze the URLs listed in the llms.txt file. They are returned as absolute URLs, ready to pass to the next tool call.
      3. Then fetch specific documentation pages relevant to the user's question with the subsequent tool call.
    `;

// Listed when the package list is late. Bare package names still resolve once it loads.
const LOADING_DESCRIPTION = `
      You must use this tool to answer any questions related to MUI components or documentation.

      The list of available packages is still loading. It replaces this note once loaded: list the tools again to see it.

      1. Pass the package names that match the question as the "sources" argument, for example "@mui/material" or "@mui/x-data-grid". Each name resolves to that package's llms.txt. If it's just one, let it be an array with one entry.${NEXT_STEPS}`;

const UNAVAILABLE_TEXT =
  'useMuiDocs is unavailable: the MUI docs catalog could not be loaded. ' +
  'Call fetchDocs with an llms.txt URL instead, for example https://mui.com/material-ui/llms.txt.';

const LOADING_TEXT =
  'useMuiDocs is not ready yet: the MUI docs catalog is still loading. ' +
  'Retry in a moment, or call fetchDocs with an llms.txt URL, for example https://mui.com/material-ui/llms.txt.';

interface RegisterUseMuiDocsOptions {
  useMuiDocsReady: DocsTools['useMuiDocsReady'];
  /** Passed in, not imported, so the lib still loads only through `stdio.ts`'s dynamic import. */
  inputSchema: UseMuiDocsTool['inputSchema'];
  logger: Logger;
  listWaitMs?: number;
  callWaitMs?: number;
}

/**
 * Register `useMuiDocs` before `connect`. Waits briefly for the package list so the tool is listed
 * with it; if the list is late, lists the tool with a loading note and swaps the list in on arrival.
 */
export async function registerUseMuiDocsTool(
  server: McpServer,
  options: RegisterUseMuiDocsOptions,
): Promise<void> {
  const {
    useMuiDocsReady,
    inputSchema,
    logger,
    listWaitMs = LIST_WAIT_MS,
    callWaitMs = CALL_WAIT_MS,
  } = options;

  const loaded = await waitFor(useMuiDocsReady, listWaitMs);
  if (loaded) {
    server.registerTool(
      loaded.name,
      { description: loaded.description, inputSchema: loaded.inputSchema.shape },
      buildDocsHandler(loaded, logger),
    );
    return;
  }

  // The list is late (`undefined`) or failed (`null`): list the tool anyway, so clients that list
  // tools once still see it. A call waits for the list, capped.
  const lateTool = {
    name: 'useMuiDocs',
    execute: async (input: unknown, context?: { signal?: AbortSignal }) => {
      const tool = await waitFor(useMuiDocsReady, callWaitMs, context?.signal);
      if (tool === undefined) {
        throw new Error(LOADING_TEXT);
      }
      if (tool === null) {
        throw new Error(UNAVAILABLE_TEXT);
      }
      return tool.execute(input as Parameters<typeof tool.execute>[0], context);
    },
  };
  const registered = server.registerTool(
    lateTool.name,
    {
      description: loaded === null ? UNAVAILABLE_TEXT : LOADING_DESCRIPTION,
      inputSchema: inputSchema.shape,
    },
    buildDocsHandler(lateTool, logger),
  );

  if (loaded === undefined) {
    // Sends tools/list_changed, so the list (or the unavailable note) reaches clients that follow it.
    useMuiDocsReady.then((tool) => {
      registered.update({ description: tool ? tool.description : UNAVAILABLE_TEXT });
    });
  }
}
