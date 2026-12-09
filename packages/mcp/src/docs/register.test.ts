import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { registerFetchDocsTool, registerUseMuiDocsTool } from './register';

type Server = Parameters<typeof registerFetchDocsTool>[0];
type FetchTool = Parameters<typeof registerFetchDocsTool>[1];
type DocsTools = Parameters<typeof registerUseMuiDocsTool>[1];
type UseOptions = NonNullable<Parameters<typeof registerUseMuiDocsTool>[3]>;

const fakeTool = (name: string) => ({
  name,
  description: `${name} description`,
  inputSchema: z.object({ q: z.string() }),
  outputSchema: z.string(),
  execute: vi.fn(async () => 'docs content'),
});

const makeServer = () => {
  const registered = { update: vi.fn() };
  return { registered, registerTool: vi.fn((..._args: unknown[]) => registered) };
};

const callHandler = (server: ReturnType<typeof makeServer>, input: unknown, extra = {}) => {
  const handler = server.registerTool.mock.calls[0][2] as (
    input: unknown,
    extra: unknown,
  ) => Promise<unknown>;
  return handler(input, extra);
};

const register = (
  server: ReturnType<typeof makeServer>,
  useMuiDocsReady: Promise<unknown>,
  options: UseOptions = {},
) =>
  registerUseMuiDocsTool(
    server as unknown as Server,
    {
      useMuiDocsReady,
      useMuiDocsLoading: {
        name: 'useMuiDocs',
        description: 'still loading, list the tools again',
        inputSchema: z.object({ sources: z.array(z.string()) }),
      },
    } as unknown as DocsTools,
    vi.fn(),
    { listWaitMs: 0, callWaitMs: 1000, ...options },
  );

const deferred = <T>() => {
  let resolve: (value: T) => void = () => {};
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
};

describe('registerFetchDocsTool', () => {
  it('registers fetchDocs', () => {
    const server = makeServer();

    registerFetchDocsTool(
      server as unknown as Server,
      fakeTool('fetchDocs') as unknown as FetchTool,
      vi.fn(),
    );

    expect(server.registerTool).toHaveBeenCalledTimes(1);
    expect(server.registerTool.mock.calls[0][0]).toBe('fetchDocs');
  });
});

describe('registerUseMuiDocsTool', () => {
  it('registers the loaded tool, with the package list, when it loads in time', async () => {
    const server = makeServer();
    const loaded = { ...fakeTool('useMuiDocs'), description: 'with package links' };

    await register(server, Promise.resolve(loaded), { listWaitMs: 1000 });

    expect(server.registerTool).toHaveBeenCalledTimes(1);
    expect(server.registerTool.mock.calls[0][1]).toMatchObject({
      description: 'with package links',
    });
    expect(server.registered.update).not.toHaveBeenCalled();
  });

  it('registers it with a loading note when the list is late, then swaps the list in', async () => {
    const server = makeServer();
    const ready = deferred<unknown>();

    await register(server, ready.promise);

    expect(server.registerTool.mock.calls[0][0]).toBe('useMuiDocs');
    expect(server.registerTool.mock.calls[0][1]).toMatchObject({
      description: expect.stringContaining('list the tools again'),
    });

    ready.resolve({ ...fakeTool('useMuiDocs'), description: 'with package links' });
    await ready.promise;
    await Promise.resolve();

    expect(server.registered.update).toHaveBeenCalledWith({ description: 'with package links' });
  });

  it('swaps in the unavailable note when the late list fails', async () => {
    const server = makeServer();
    const ready = deferred<unknown>();

    await register(server, ready.promise);
    ready.resolve(null);
    await ready.promise;
    await Promise.resolve();

    expect(server.registered.update).toHaveBeenCalledWith({
      description: expect.stringContaining('fetchDocs'),
    });
  });

  it('runs a call to the late tool once the list loads', async () => {
    const server = makeServer();
    const ready = deferred<unknown>();
    const loaded = fakeTool('useMuiDocs');

    await register(server, ready.promise);
    const call = callHandler(server, { sources: ['@mui/material'] });
    ready.resolve(loaded);

    expect(await call).toEqual({ content: [{ type: 'text', text: 'docs content' }] });
    expect(loaded.execute).toHaveBeenCalledWith(
      { sources: ['@mui/material'] },
      { signal: undefined },
    );
  });

  it('rejects a call with a retry hint when the list is still loading after the cap', async () => {
    const server = makeServer();

    await register(server, new Promise(() => {}), { callWaitMs: 0 });

    await expect(callHandler(server, { sources: ['@mui/material'] })).rejects.toThrow(
      /still loading.*fetchDocs/,
    );
  });

  it('rejects a call with a fetchDocs hint when the list failed', async () => {
    const server = makeServer();

    await register(server, Promise.resolve(null), { listWaitMs: 1000 });

    expect(server.registerTool.mock.calls[0][1]).toMatchObject({
      description: expect.stringContaining('unavailable'),
    });
    await expect(callHandler(server, { sources: ['@mui/material'] })).rejects.toThrow(
      /unavailable.*fetchDocs/,
    );
  });

  it('stops waiting when the call is aborted', async () => {
    const server = makeServer();
    const controller = new AbortController();

    await register(server, new Promise(() => {}));
    const call = callHandler(server, { sources: [] }, { signal: controller.signal });
    controller.abort(new Error('cancelled'));

    await expect(call).rejects.toThrow('cancelled');
  });
});
