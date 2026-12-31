import * as React from 'react';
import { act, render, renderHook, waitFor } from '@mui/internal-test-utils';
import { describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import type { ChatAdapter, ChatListMessagesResult } from '../adapters';
import { ChatProvider } from '../ChatProvider';
import type { ChatProviderProps } from '../ChatProvider';
import { processStream } from '../stream';
import type { ChatRealtimeEvent } from '../types/chat-realtime';
import type { ChatMessageChunk } from '../types/chat-stream';
import { useChat } from './useChat';
import { useChatStore } from './useChatStore';

// A pin passes on the previous implementation too and guards behavior this change must keep.

function page(conversationId: string): ChatListMessagesResult {
  return {
    messages: [{ id: `${conversationId}-1`, conversationId, role: 'user', parts: [] }],
    hasMore: false,
  };
}

type ListMessages = NonNullable<ChatAdapter['listMessages']>;

// Resolves in a later task, so a promise that doesn't wait for the page settles first.
const slowListMessages = () =>
  vi.fn<ListMessages>(
    ({ conversationId }) =>
      new Promise((resolve) => {
        setTimeout(() => resolve(page(conversationId)), 0);
      }),
  );

function setup({
  adapter: overrides,
  ...initialProps
}: Partial<Omit<ChatProviderProps, 'children' | 'adapter'>> & {
  adapter?: Partial<Pick<ChatAdapter, 'reconnectToStream'>> & {
    sendMessage?: Mock<ChatAdapter['sendMessage']>;
    listMessages?: Mock<ListMessages>;
  };
} = {}) {
  let emit: (event: ChatRealtimeEvent) => void = () => {};
  const signals: AbortSignal[] = [];
  const adapter = {
    sendMessage: vi.fn<ChatAdapter['sendMessage']>(async ({ signal }) => {
      signals.push(signal);
      return new ReadableStream({
        start(controller) {
          controller.enqueue({ type: 'start', messageId: 'reply' });
          controller.enqueue({ type: 'text-start', id: 't' });
          controller.enqueue({ type: 'text-delta', id: 't', delta: 'Hi' });
        },
      });
    }),
    listMessages: vi.fn<ListMessages>(async ({ conversationId }) => page(conversationId)),
    stop: vi.fn(),
    subscribe: ({ onEvent }: { onEvent: (event: ChatRealtimeEvent) => void }) => {
      emit = onEvent;
      return () => {};
    },
    ...overrides,
  };
  let props = initialProps;
  const view = renderHook(() => ({ chat: useChat(), store: useChatStore() }), {
    wrapper: ({ children }: React.PropsWithChildren) => (
      <ChatProvider adapter={adapter} {...props}>
        {children}
      </ChatProvider>
    ),
  });

  return {
    adapter,
    signals,
    get chat() {
      return view.result.current.chat;
    },
    get store() {
      return view.result.current.store;
    },
    emit: (event: ChatRealtimeEvent) => emit(event),
    requested: () => adapter.listMessages.mock.calls.map(([input]) => input.conversationId),
    setProps(next: Partial<ChatProviderProps>) {
      props = { ...props, ...next };
      view.rerender();
    },
    async settle() {
      await act(async () => {
        await new Promise((resolve) => {
          setTimeout(resolve, 0);
        });
      });
      adapter.listMessages.mockClear();
      adapter.stop.mockClear();
    },
    async stream() {
      act(() => {
        void view.result.current.chat.sendMessage({ parts: [{ type: 'text', text: 'x' }] });
      });
      await waitFor(() => expect(view.result.current.store.state.messageIds).toContain('reply'));
    },
  };
}

describe('switching again during a conversation switch', () => {
  type View = ReturnType<typeof setup>;
  const routes = {
    action: (view: View, id: string | undefined) => void view.chat.setActiveConversation(id),
    store: (view: View, id: string | undefined) => view.store.setActiveConversation(id),
  };
  const routeNames = ['action', 'store'] as const;
  const routePairs = routeNames.flatMap((outer) =>
    routeNames.map((inner) => [outer, inner] as const),
  );

  it.each(routeNames)(
    'keeps the thread and loads the next conversation when `onActiveConversationChange` switches back (%s)',
    async (route) => {
      const view = setup({
        activeConversationId: 'A',
        onActiveConversationChange: (id) => {
          if (id === 'B') {
            view.store.setComposerValue('draft');
            routes[route](view, 'A');
          }
        },
      });
      await view.settle();

      await act(async () => {
        await view.chat.setActiveConversation('B');
      });
      expect(view.store.state.activeConversationId).toBe('A');
      expect(view.requested()).toEqual([]);
      expect(view.store.state.messageIds).toEqual(['A-1']);

      await act(async () => view.setProps({ activeConversationId: 'C' }));
      expect(view.requested()).toEqual(['C']);
      expect(view.store.state.messageIds).toEqual(['C-1']);
    },
  );

  it.each([
    ['store', 'store', false],
    ['store', 'action', true],
    ['action', 'store', true],
    ['action', 'action', true],
  ] as const)(
    'keeps the thread when `onActiveConversationChange` switches back while a reply streams (switch: %s, nested: %s, stopped: %s)',
    async (outer, inner, isStopped) => {
      const view = setup({
        initialActiveConversationId: 'A',
        onActiveConversationChange: (id) => {
          if (id === 'B') {
            view.store.setComposerValue('draft');
            routes[inner](view, 'A');
          }
        },
      });
      await view.settle();
      await view.stream();

      await act(async () => routes[outer](view, 'B'));
      await waitFor(() => expect(view.store.state.isStreaming).toBe(!isStopped));
      expect(view.signals[0].aborted).toBe(isStopped);
      expect(view.requested()).toEqual([]);
      expect(view.store.state.messageIds).toContain('reply');
    },
  );

  it.each(routeNames)(
    'loads only the conversation `onActiveConversationChange` redirects to, and resolves once it loaded (%s)',
    async (route) => {
      const view = setup({
        initialActiveConversationId: 'A',
        adapter: { listMessages: slowListMessages() },
        onActiveConversationChange: (id) => {
          if (id === 'B') {
            routes[route](view, 'C');
          }
        },
      });
      await view.settle();

      let statusWhenResolved: string | undefined;
      await act(async () => {
        await view.chat.setActiveConversation('B');
        statusWhenResolved = view.store.state.historyStatus;
      });
      expect(statusWhenResolved).toBe('loaded');
      expect(view.requested()).toEqual(['C']);
      expect(view.store.state.messageIds).toEqual(['C-1']);
    },
  );

  describe.each(['an abort listener', '`adapter.stop()`'])('from %s', (source) => {
    it.each(routePairs)(
      'loads only the conversation opened while the reply is stopped (switch: %s, nested: %s)',
      async (outer, inner) => {
        const view = setup({ initialActiveConversationId: 'A' });
        await view.settle();
        await view.stream();
        const openC = () => routes[inner](view, 'C');
        if (source === '`adapter.stop()`') {
          view.adapter.stop.mockImplementation(openC);
        } else {
          view.signals[0].addEventListener('abort', openC);
        }

        await act(async () => routes[outer](view, 'B'));
        expect(view.store.state.activeConversationId).toBe('C');
        expect(view.requested()).toEqual(['C']);
        expect(view.store.state.messageIds).toEqual(['C-1']);
        expect(view.adapter.stop).toHaveBeenCalledTimes(1);
      },
    );
  });

  it('restores a controlled active conversation when `adapter.stop()` redirects (pin)', async () => {
    const view = setup({ activeConversationId: 'A' });
    await view.settle();
    await view.stream();
    view.adapter.stop.mockImplementationOnce(() => view.store.setActiveConversation('C'));

    await act(async () => view.setProps({ activeConversationId: 'B' }));
    expect(view.signals[0].aborted).toBe(true);
    expect(view.requested().slice(0, 2)).toEqual(['C', 'B']);
    expect(view.store.state).toMatchObject({
      activeConversationId: 'B',
      historyStatus: 'loaded',
      messageIds: ['B-1'],
    });
  });

  it.each(routeNames)(
    'loads the conversation `onActiveConversationChange` opens when the active one is removed (%s)',
    async (route) => {
      const view = setup({
        initialConversations: [{ id: 'A' }, { id: 'B' }],
        initialActiveConversationId: 'A',
        onActiveConversationChange: (id) => {
          if (id === undefined) {
            routes[route](view, 'B');
          }
        },
      });
      await view.settle();

      act(() => view.emit({ type: 'conversation-removed', conversationId: 'A' }));
      expect(view.requested()).toEqual(['B']);
      expect(view.store.state.historyStatus).toBe('loading');
      expect(view.store.state.isLoadingHistory).toBe(true);

      await waitFor(() => expect(view.store.state.historyStatus).toBe('loaded'));
      expect(view.store.state.messageIds).toEqual(['B-1']);
      expect(view.store.state.historyStatus).toBe('loaded');
    },
  );

  it.each([
    ['uncontrolled', false],
    ['controlled', true],
  ])(
    'clears the thread once when the active conversation is removed (%s messages, pin)',
    async (_, controlled) => {
      const onMessagesChange = vi.fn();
      const view = setup({
        initialConversations: [{ id: 'A' }],
        initialActiveConversationId: 'A',
        onMessagesChange,
        ...(controlled ? { messages: page('A').messages } : {}),
      });
      await view.settle();
      onMessagesChange.mockClear();

      act(() => view.emit({ type: 'conversation-removed', conversationId: 'A' }));
      expect(onMessagesChange.mock.calls).toEqual([[[]]]);
      expect(view.adapter.stop).not.toHaveBeenCalled();
      expect(view.requested()).toEqual([]);
      expect(view.store.state.historyStatus).toBe('idle');
    },
  );

  it('does not clear controlled messages when another conversation is opened as the active one is removed', async () => {
    const onMessagesChange = vi.fn();
    const view = setup({
      initialConversations: [{ id: 'A' }, { id: 'B' }],
      initialActiveConversationId: 'A',
      messages: page('A').messages,
      onMessagesChange,
      onActiveConversationChange: (id) => {
        if (id === undefined) {
          view.store.setActiveConversation('B');
        }
      },
    });
    await view.settle();
    onMessagesChange.mockClear();

    await act(async () => view.emit({ type: 'conversation-removed', conversationId: 'A' }));
    expect(onMessagesChange.mock.calls).toEqual([[page('B').messages]]);
  });

  it('stops a kept reply when `onActiveConversationChange` redirects to another conversation', async () => {
    const view = setup({
      onActiveConversationChange: (id) => {
        if (id === 'new') {
          view.store.setActiveConversation('C');
        }
      },
    });
    await view.settle();
    await view.stream();
    act(() => view.emit({ type: 'conversation-added', conversation: { id: 'new' } }));

    await act(async () => {
      await view.chat.setActiveConversation('new');
    });
    expect(view.signals[0].aborted).toBe(true);
    expect(view.adapter.stop).toHaveBeenCalledTimes(1);
    expect(view.requested()).toEqual(['C']);
    expect(view.store.state.messageIds).toEqual(['C-1']);
  });

  it.each([
    ['messageIds', 'uncontrolled'],
    ['isLoadingHistory', 'uncontrolled'],
    ['isLoadingHistory', 'controlled'],
    ['historyStatus', 'uncontrolled'],
    ['historyStatus', 'controlled'],
  ] as const)(
    'does not request a conversation left when `%s` changes as its load starts (%s messages)',
    async (key, mode) => {
      const view = setup({
        initialActiveConversationId: 'A',
        ...(mode === 'controlled' ? { messages: page('A').messages } : {}),
      });
      await view.settle();
      let previous = view.store.state[key];
      view.store.subscribe((state) => {
        const isChanged = state[key] !== previous;
        previous = state[key];
        if (isChanged && state.activeConversationId === 'B') {
          view.store.setActiveConversation(undefined);
        }
      });

      await act(async () => {
        await view.chat.setActiveConversation('B');
      });
      expect(view.requested()).toEqual([]);
      expect(view.store.state.historyStatus).toBe('idle');
      expect(view.store.state.isLoadingHistory).toBe(false);
    },
  );

  it.each(
    routeNames.flatMap((route) =>
      (['isLoadingHistory', 'historyStatus'] as const).flatMap((key) =>
        (['uncontrolled', 'controlled'] as const).map((mode) => [route, key, mode] as const),
      ),
    ),
  )(
    'loads the reopened conversation after a redirect on %s / %s (%s messages)',
    async (route, key, mode) => {
      const view = setup({
        initialActiveConversationId: 'A',
        ...(mode === 'controlled' ? { messages: page('A').messages } : {}),
      });
      await view.settle();
      let step = 0;
      view.store.subscribe((state) => {
        const isLoading =
          key === 'isLoadingHistory' ? state.isLoadingHistory : state.historyStatus === 'loading';
        if (step === 0 && state.activeConversationId === 'B' && isLoading) {
          step = 1;
          view.store.setActiveConversation('C');
        } else if (step === 1 && state.activeConversationId === 'C' && !state.isLoadingHistory) {
          step = 2;
          view.store.setActiveConversation('B');
        }
      });

      await act(async () => {
        if (route === 'action') {
          await view.chat.setActiveConversation('B');
        } else {
          view.store.setActiveConversation('B');
        }
      });

      expect(step).toBe(2);
      expect(view.requested()).toEqual(['B']);
      expect(view.store.state).toMatchObject({
        activeConversationId: 'B',
        historyStatus: 'loaded',
        isLoadingHistory: false,
      });
    },
  );

  it.each(
    routeNames.flatMap((route) =>
      (['uncontrolled', 'controlled'] as const).map((mode) => [route, mode] as const),
    ),
  )(
    'loads the reopened conversation after a synchronous listMessages throw (%s, %s messages)',
    async (route, mode) => {
      let step = 0;
      const view = setup({
        initialActiveConversationId: 'A',
        ...(mode === 'controlled' ? { messages: page('A').messages } : {}),
        adapter: {
          listMessages: vi.fn<ListMessages>(({ conversationId }) => {
            if (conversationId === 'B' && step === 0) {
              step = 1;
              view.store.setActiveConversation('C');
              throw new Error('cancelled');
            }
            return Promise.resolve(page(conversationId));
          }),
        },
      });
      await view.settle();
      view.store.subscribe((state) => {
        if (step === 1 && state.activeConversationId === 'C' && !state.isLoadingHistory) {
          step = 2;
          view.store.setActiveConversation('B');
        }
      });

      await act(async () => {
        if (route === 'action') {
          await view.chat.setActiveConversation('B');
        } else {
          view.store.setActiveConversation('B');
        }
        await view.chat.setActiveConversation('B');
      });

      expect(step).toBe(2);
      expect(view.requested()).toEqual(['B', 'B']);
      expect(view.store.state).toMatchObject({
        activeConversationId: 'B',
        historyStatus: 'loaded',
        isLoadingHistory: false,
        messageIds: ['B-1'],
      });
    },
  );

  it.each(['B', undefined])(
    'keeps a conversation loading when it is opened as the messages are reset for %s',
    async (id) => {
      const view = setup({ initialActiveConversationId: 'A' });
      await view.settle();
      view.store.subscribe((state) => {
        if (state.activeConversationId === id && state.messageIds.length === 0) {
          view.store.setActiveConversation('C');
        }
      });

      act(() => view.store.setActiveConversation(id));
      expect(view.requested()).toEqual(['C']);
      expect(view.store.state.historyStatus).toBe('loading');
      expect(view.store.state.isLoadingHistory).toBe(true);
      await waitFor(() => expect(view.store.state.historyStatus).toBe('loaded'));
      expect(view.store.state.messageIds).toEqual(['C-1']);
    },
  );

  it.each(['messageIds', 'hasMoreHistory'] as const)(
    'does not apply the rest of a page when `%s` changing opens another conversation',
    async (key) => {
      const view = setup({
        initialActiveConversationId: 'A',
        adapter: {
          listMessages: vi.fn<ListMessages>(({ conversationId }) =>
            conversationId === 'C'
              ? new Promise(() => {})
              : Promise.resolve({ ...page(conversationId), cursor: 'older', hasMore: true }),
          ),
        },
      });
      await view.settle();
      view.store.subscribe((state) => {
        if (
          state.activeConversationId === 'B' &&
          (key === 'messageIds' ? state.messageIds.includes('B-1') : state.hasMoreHistory)
        ) {
          view.store.setActiveConversation('C');
        }
      });

      await act(async () => view.store.setActiveConversation('B'));
      expect(view.store.state).toMatchObject({
        activeConversationId: 'C',
        historyStatus: 'loading',
        hasMoreHistory: false,
        historyCursor: undefined,
      });
    },
  );

  it('keeps the error of a conversation opened as the previous one is marked loaded', async () => {
    const view = setup({
      initialActiveConversationId: 'A',
      adapter: {
        listMessages: vi.fn<ListMessages>(({ conversationId }) => {
          if (conversationId === 'C') {
            throw new Error('Unavailable');
          }
          return Promise.resolve(page(conversationId));
        }),
      },
    });
    await view.settle();
    view.store.subscribe((state) => {
      if (state.activeConversationId === 'B' && state.historyStatus === 'loaded') {
        // The first notification still carries the status of `A`.
        if (state.messageIds.includes('B-1')) {
          view.store.setActiveConversation('C');
        }
      }
    });

    await act(async () => view.store.setActiveConversation('B'));
    expect(view.store.state).toMatchObject({ activeConversationId: 'C', historyStatus: 'error' });
    expect(view.store.state.error?.message).toBe('Unavailable');
  });

  it('keeps a new chat reply that waits to reconnect when the store opens its conversation', async () => {
    let open: (() => void) | undefined;
    const reconnectToStream = vi.fn<NonNullable<ChatAdapter['reconnectToStream']>>(
      async () => new ReadableStream(),
    );
    const view = setup({
      onMessagesChange: (messages) => {
        if (messages.some((message) => message.status === 'error')) {
          queueMicrotask(() => {
            open?.();
            open = undefined;
          });
        }
      },
      adapter: {
        sendMessage: vi.fn<ChatAdapter['sendMessage']>(
          async () =>
            new ReadableStream({
              start(controller) {
                controller.enqueue({ type: 'start', messageId: 'reply', conversationId: 'new' });
                controller.close();
              },
            }),
        ),
        reconnectToStream,
      },
    });
    await view.settle();
    open = () => view.store.setActiveConversation('new');

    act(() => {
      void view.chat.sendMessage({ parts: [{ type: 'text', text: 'x' }] });
    });
    await waitFor(() => expect(reconnectToStream).toHaveBeenCalledTimes(1));
    expect(view.store.state.activeConversationId).toBe('new');
    expect(view.store.state.streamingConversationId).toBe('new');
    expect(view.requested()).toEqual([]);
    expect(view.adapter.stop).not.toHaveBeenCalled();
  });

  it.each(['store', 'removal'] as const)(
    'stops a reply that waits to reconnect when its conversation is left (%s)',
    async (route) => {
      let leave: (() => void) | undefined;
      const reconnectToStream = vi.fn(async () => null);
      const view = setup({
        initialConversations: [{ id: 'A' }, { id: 'B' }],
        initialActiveConversationId: 'A',
        onMessagesChange: (messages) => {
          if (messages.some((message) => message.status === 'error')) {
            // Runs after the stream has disconnected and before the reconnect starts.
            queueMicrotask(() => {
              leave?.();
              leave = undefined;
            });
          }
        },
        adapter: {
          sendMessage: vi.fn<ChatAdapter['sendMessage']>(
            async () =>
              new ReadableStream({
                start(controller) {
                  controller.enqueue({ type: 'start', messageId: 'reply' });
                  controller.close();
                },
              }),
          ),
          reconnectToStream,
        },
      });
      await view.settle();
      leave = () => {
        expect(view.store.state.isStreaming).toBe(false);
        if (route === 'store') {
          view.store.setActiveConversation('B');
        } else {
          view.emit({ type: 'conversation-removed', conversationId: 'A' });
        }
      };

      await act(async () => {
        await view.chat.sendMessage({ parts: [{ type: 'text', text: 'x' }] });
      });
      expect(leave).toBe(undefined);
      expect(view.adapter.stop).toHaveBeenCalledTimes(1);
      expect(reconnectToStream).not.toHaveBeenCalled();
    },
  );

  it.each(['action', 'removal'] as const)(
    'stops an app-driven unscoped stream when the active conversation is cleared (%s)',
    async (route) => {
      const view = setup({
        initialConversations: [{ id: 'A' }],
        initialActiveConversationId: 'A',
      });
      await view.settle();
      const controller = new AbortController();
      let chunks!: ReadableStreamDefaultController<ChatMessageChunk>;
      let processing!: ReturnType<typeof processStream>;
      const stream = new ReadableStream<ChatMessageChunk>({
        start(streamController) {
          chunks = streamController;
          chunks.enqueue({ type: 'start', messageId: 'reply' });
          chunks.enqueue({ type: 'text-start', id: 't' });
        },
      });
      await act(async () => {
        view.store.setActiveStreamAbortController(controller);
        processing = processStream(view.store, stream, { signal: controller.signal });
      });
      expect(view.store.state).toMatchObject({
        isStreaming: true,
        streamingConversationId: undefined,
      });

      await act(async () => {
        if (route === 'action') {
          await view.chat.setActiveConversation(undefined);
        } else {
          view.emit({ type: 'conversation-removed', conversationId: 'A' });
        }
        if (!controller.signal.aborted) {
          chunks.enqueue({ type: 'text-delta', id: 't', delta: 'Late reply' });
          chunks.enqueue({ type: 'finish', messageId: 'reply' });
        }
        await processing;
      });

      expect(controller.signal.aborted).toBe(true);
      expect(view.adapter.stop).toHaveBeenCalledTimes(1);
      expect(view.store.state.messageIds).toEqual([]);
    },
  );

  describe.each(['action', 'removal'] as const)('switching by %s', (route) => {
    it.each(
      (['replaces a stream', 'sends a message', 'starts a stream while idle'] as const).flatMap(
        (scenario) =>
          (['uncontrolled', 'controlled'] as const).map((mode) => [scenario, mode] as const),
      ),
    )(
      'keeps the reply when the active conversation callback %s (%s messages)',
      async (scenario, mode) => {
        const previous = new AbortController();
        const replacement = new AbortController();
        let reply: Promise<unknown> | undefined;
        let chunks!: ReadableStreamDefaultController<ChatMessageChunk>;
        const stream = new ReadableStream<ChatMessageChunk>({
          start(controller) {
            chunks = controller;
          },
        });
        const sendMessage = vi.fn<ChatAdapter['sendMessage']>(async () => stream);
        const view = setup({
          initialConversations: [{ id: 'A' }, { id: 'B' }],
          initialActiveConversationId: 'A',
          ...(mode === 'controlled' ? { messages: page('A').messages } : {}),
          adapter: { sendMessage },
          onActiveConversationChange: (id) => {
            if (route === 'removal' && id === undefined) {
              // The idle compatibility stop runs only when the switch includes an action.
              if (scenario === 'starts a stream while idle') {
                void view.chat.setActiveConversation('B');
              } else {
                view.store.setActiveConversation('B');
              }
            }
            if (id !== 'B') {
              return;
            }

            previous.abort();
            if (scenario === 'sends a message') {
              view.store.setStreaming(false);
              reply = view.chat.sendMessage({ parts: [{ type: 'text', text: 'Hi' }] });
            } else {
              view.store.setActiveStreamAbortController(replacement);
              if (scenario === 'replaces a stream') {
                view.store.setStreaming(true, id);
              }
              reply = processStream(view.store, stream, {
                conversationId: id,
                signal: replacement.signal,
              });
            }
          },
        });
        await view.settle();

        if (scenario !== 'starts a stream while idle') {
          act(() => {
            view.store.setActiveStreamAbortController(previous);
            view.store.setStreaming(true, 'A');
          });
        }

        await act(async () => {
          if (route === 'action') {
            await view.chat.setActiveConversation('B');
          } else {
            view.emit({ type: 'conversation-removed', conversationId: 'A' });
          }
        });

        const signal =
          scenario === 'sends a message' ? sendMessage.mock.calls[0][0].signal : replacement.signal;
        expect(signal.aborted).toBe(false);

        await act(async () => {
          chunks.enqueue({ type: 'start', messageId: 'reply' });
          chunks.enqueue({ type: 'text-start', id: 't' });
          chunks.enqueue({ type: 'text-delta', id: 't', delta: 'Hi' });
          chunks.enqueue({ type: 'finish', messageId: 'reply' });
          chunks.close();
          await reply;
        });

        expect(view.chat.messages.find((message) => message.id === 'reply')).toMatchObject({
          conversationId: 'B',
          parts: [{ type: 'text', text: 'Hi' }],
        });
      },
    );
  });

  it('resolves with the conversation a subscriber opens as the load starts', async () => {
    const view = setup({
      initialActiveConversationId: 'A',
      adapter: { listMessages: slowListMessages() },
    });
    await view.settle();
    view.store.subscribe((state) => {
      if (state.activeConversationId === 'B') {
        view.store.setActiveConversation('C');
      }
    });

    let statusWhenResolved: string | undefined;
    await act(async () => {
      await view.chat.setActiveConversation('B');
      statusWhenResolved = view.store.state.historyStatus;
    });
    expect(view.requested()).toEqual(['C']);
    expect(statusWhenResolved).toBe('loaded');
  });

  it('opens the conversation `adapter.stop()` selects while nothing streams', async () => {
    const view = setup({ initialActiveConversationId: 'A' });
    await view.settle();
    view.adapter.stop.mockImplementation(() => void view.chat.setActiveConversation('C'));

    await act(async () => {
      await view.chat.setActiveConversation('B');
    });
    expect(view.store.state.activeConversationId).toBe('C');
    expect(view.requested()).toEqual(['C']);
    expect(view.adapter.stop).toHaveBeenCalledTimes(1);
  });

  it('loads the opened conversation when `adapter.stop()` throws', async () => {
    const view = setup({ initialActiveConversationId: 'A' });
    await view.settle();
    await view.stream();
    view.adapter.stop.mockImplementationOnce(() => {
      throw new Error('Boom');
    });

    await act(async () => {
      await expect(view.chat.setActiveConversation('B')).rejects.toThrow('Boom');
    });
    expect(view.requested()).toEqual(['B']);
    expect(view.store.state.messageIds).toEqual(['B-1']);
  });

  it.each(['action', 'store', 'removal'] as const)(
    'stops the reply and settles the thread when `onActiveConversationChange` throws (%s)',
    async (route) => {
      const view = setup({
        initialConversations: [{ id: 'A' }],
        initialActiveConversationId: 'A',
        onActiveConversationChange: () => {
          throw new Error('Boom');
        },
      });
      await view.settle();
      await view.stream();

      let error: unknown;
      await act(async () => {
        let switching: Promise<void> | undefined;
        try {
          if (route === 'action') {
            switching = view.chat.setActiveConversation('B');
          } else if (route === 'store') {
            view.store.setActiveConversation('B');
          } else {
            view.emit({ type: 'conversation-removed', conversationId: 'A' });
          }
        } catch (caught) {
          error = caught;
        }
        expect(view.signals[0].aborted).toBe(true);
        expect(view.store.state.isStreaming).toBe(false);
        expect(view.store.state.messageIds).toEqual([]);
        await switching?.catch((caught) => {
          error = caught;
        });
      });
      expect(error).toEqual(new Error('Boom'));
      expect(view.adapter.stop).toHaveBeenCalledTimes(1);
      expect(view.requested()).toEqual(route === 'removal' ? [] : ['B']);
    },
  );

  it('stops a reply started during the switch after an idle `adapter.stop()`', async () => {
    const view = setup({ initialActiveConversationId: 'A', messages: page('A').messages });
    await view.settle();
    let didSend = false;
    view.store.subscribe((state) => {
      if (state.activeConversationId === 'B' && state.isLoadingHistory && !didSend) {
        didSend = true;
        void view.chat.sendMessage({ parts: [{ type: 'text', text: 'x' }] });
        view.store.setActiveConversation('C');
      }
    });
    await act(async () => {
      await view.chat.setActiveConversation('B');
    });
    expect(view.signals[0].aborted).toBe(true);
    expect(view.requested()).toEqual(['C']);
  });

  it('rejects when `onError` throws for a page that fails (pin)', async () => {
    const view = setup({
      initialActiveConversationId: 'A',
      adapter: {
        listMessages: vi.fn<ListMessages>(({ conversationId }) =>
          conversationId === 'B'
            ? Promise.reject(new Error('Unavailable'))
            : Promise.resolve(page(conversationId)),
        ),
      },
      onError: () => {
        throw new Error('Boom');
      },
    });
    await view.settle();
    await act(async () => {
      await expect(view.chat.setActiveConversation('B')).rejects.toThrow('Boom');
    });
  });

  it('does not stop a stream already scoped to the opened conversation (pin)', async () => {
    const view = setup({ initialActiveConversationId: 'A' });
    await view.settle();
    act(() => view.store.setStreaming(true, 'B'));
    await act(async () => view.store.setActiveConversation('B'));
    expect(view.adapter.stop).not.toHaveBeenCalled();
  });

  it('calls `adapter.stop()` once when `setActiveConversation()` is called while nothing streams (pin)', async () => {
    const view = setup({ initialActiveConversationId: 'A' });
    await view.settle();
    await act(async () => {
      await view.chat.setActiveConversation('B');
    });
    expect(view.adapter.stop).toHaveBeenCalledTimes(1);
  });

  it.each(['C', undefined])(
    'does not write the buffered reply into the conversation an adapter abort listener opens (%s)',
    async (target) => {
      const view = setup({
        initialActiveConversationId: 'A',
        streamFlushInterval: 10000,
        adapter: {
          sendMessage: vi.fn<ChatAdapter['sendMessage']>(async ({ signal }) => {
            // Registered before the stream is read, so it runs before the buffer is flushed.
            signal.addEventListener('abort', () => view.store.setActiveConversation(target));
            return new ReadableStream({
              start(controller) {
                controller.enqueue({ type: 'start', messageId: 'reply' });
                controller.enqueue({ type: 'text-start', id: 't' });
                controller.enqueue({ type: 'text-delta', id: 't', delta: 'Hi' });
              },
            });
          }),
          listMessages: vi.fn<ListMessages>(({ conversationId }) =>
            conversationId === 'A' ? Promise.resolve(page('A')) : new Promise(() => {}),
          ),
        },
      });
      await view.settle();
      await view.stream();

      await act(async () => view.store.setActiveConversation('B'));
      expect(view.store.state.activeConversationId).toBe(target);
      expect(view.store.state.messageIds).toEqual([]);
      expect(view.requested()).toEqual(target ? [target] : []);
    },
  );

  it('loads only the last of several conversations opened while the reply is stopped', async () => {
    const onMessagesChange = vi.fn();
    const view = setup({ initialActiveConversationId: 'A', onMessagesChange });
    await view.settle();
    await view.stream();
    view.signals[0].addEventListener('abort', () => view.store.setActiveConversation('C'));
    view.adapter.stop.mockImplementationOnce(() => view.store.setActiveConversation('D'));

    await act(async () => {
      await view.chat.setActiveConversation('B');
    });
    expect(view.requested()).toEqual(['D']);
    expect(view.store.state.messageIds).toEqual(['D-1']);
    // Only the final conversation resets the thread.
    const resets = onMessagesChange.mock.calls.filter(([messages]) => messages.length === 0);
    expect(resets).toHaveLength(1);
  });

  it('opens the destination when `adapter.stop()` switches away and back', async () => {
    const view = setup({ initialActiveConversationId: 'A' });
    await view.settle();
    view.adapter.stop.mockImplementationOnce(() => {
      view.store.setActiveConversation('C');
      view.store.setActiveConversation('A');
    });

    await act(async () => {
      await view.chat.setActiveConversation('B');
    });
    expect(view.store.state.activeConversationId).toBe('B');
    expect(view.requested()).toEqual(['B']);
  });

  it.each(routeNames)(
    'stops the reply once when a subscriber switches as the load starts (%s, controlled messages)',
    async (route) => {
      const view = setup({ initialActiveConversationId: 'A', messages: page('A').messages });
      await view.settle();
      act(() => {
        void view.chat.sendMessage({ parts: [{ type: 'text', text: 'x' }] });
      });
      view.store.subscribe((state) => {
        if (state.activeConversationId === 'B' && state.isLoadingHistory) {
          view.store.setActiveConversation('C');
        }
      });

      await act(async () => routes[route](view, 'B'));
      expect(view.adapter.stop).toHaveBeenCalledTimes(1);
      expect(view.requested()).toEqual(['C']);
    },
  );

  it.each([
    ['uncontrolled', false],
    ['controlled', true],
  ])(
    'loads once when clearing the cursor of a removed conversation opens another one (%s messages, pin)',
    async (_, isControlled) => {
      const view = setup({
        initialConversations: [{ id: 'A' }, { id: 'B' }],
        initialActiveConversationId: 'A',
        ...(isControlled ? { messages: page('A').messages } : {}),
        onActiveConversationChange: (id) => {
          if (id === undefined) {
            view.store.setActiveConversation('B');
          }
        },
        adapter: {
          listMessages: vi.fn<ListMessages>(async ({ conversationId }) => ({
            ...page(conversationId),
            cursor: 'older',
            hasMore: true,
          })),
        },
      });
      await view.settle();
      view.store.subscribe((state) => {
        if (state.activeConversationId === 'B' && !state.hasMoreHistory) {
          view.store.setActiveConversation('C');
        }
      });

      await act(async () => view.emit({ type: 'conversation-removed', conversationId: 'A' }));
      expect(view.requested()).toEqual(['C']);
    },
  );

  it('does not paginate with the cursor of a removed conversation', async () => {
    const listMessages = vi.fn<ListMessages>(async ({ conversationId }) => {
      if (conversationId === 'B') {
        throw new Error('Unavailable');
      }
      return { ...page(conversationId), cursor: 'A-older', hasMore: true };
    });
    const view = setup({
      initialConversations: [{ id: 'A' }, { id: 'B' }],
      initialActiveConversationId: 'A',
      messages: page('A').messages,
      onActiveConversationChange: (id) => {
        if (id === undefined) {
          view.store.setActiveConversation('B');
        }
      },
      adapter: { listMessages },
    });
    await view.settle();

    await act(async () => view.emit({ type: 'conversation-removed', conversationId: 'A' }));
    expect(view.store.state).toMatchObject({ historyStatus: 'error', hasMoreHistory: false });
    await act(async () => {
      await view.chat.loadMoreHistory();
    });
    expect(listMessages).toHaveBeenLastCalledWith(
      expect.objectContaining({ conversationId: 'B', cursor: undefined }),
    );
  });

  it('resolves when the parent vetoes a switch whose page never loads', async () => {
    const view = setup({
      activeConversationId: 'A',
      adapter: {
        listMessages: vi.fn<ListMessages>(({ conversationId }) =>
          conversationId === 'B' ? new Promise(() => {}) : Promise.resolve(page(conversationId)),
        ),
      },
    });
    await view.settle();
    const onResolve = vi.fn();
    await act(async () => {
      void view.chat.setActiveConversation('B').then(onResolve);
    });
    expect(onResolve).not.toHaveBeenCalled();

    await act(async () => view.setProps({ members: [] }));
    expect(view.store.state.activeConversationId).toBe('A');
    expect(onResolve).toHaveBeenCalledTimes(1);
  });

  it('resolves a nested `setActiveConversation()` once its page has loaded', async () => {
    let statusWhenResolved: string | undefined;
    const view = setup({
      initialActiveConversationId: 'A',
      adapter: { listMessages: slowListMessages() },
      onActiveConversationChange: async (id) => {
        if (id === 'B') {
          await view.chat.setActiveConversation('C');
          statusWhenResolved = view.store.state.historyStatus;
        }
      },
    });
    await view.settle();
    await act(async () => {
      await view.chat.setActiveConversation('B');
    });
    expect(statusWhenResolved).toBe('loaded');
  });

  it('loads history when the adapter awaits the action for the same conversation', async () => {
    const view = setup({
      initialActiveConversationId: 'A',
      adapter: {
        listMessages: vi.fn<ListMessages>(async ({ conversationId }) => {
          if (conversationId === 'B') {
            await view.chat.setActiveConversation(conversationId);
          }
          return page(conversationId);
        }),
      },
    });
    await view.settle();
    const onResolve = vi.fn();

    await act(async () => {
      void view.chat.setActiveConversation('B').then(onResolve);
    });

    expect(onResolve).toHaveBeenCalledTimes(1);
    expect(view.requested()).toEqual(['B']);
    expect(view.store.state).toMatchObject({ historyStatus: 'loaded', messageIds: ['B-1'] });
  });

  it.each(['messageIds', 'historyStatus'] as const)(
    'limits redirects during settling and recovers when a subscriber alternates on %s',
    async (key) => {
      const view = setup({ initialActiveConversationId: 'A' });
      await view.settle();
      let previous = view.store.state[key];
      let redirects = 0;
      const unsubscribe = view.store.subscribe((state) => {
        const changed = state[key] !== previous;
        previous = state[key];
        const shouldSwitch =
          key === 'messageIds' ? state.messageIds.length === 0 : state.historyStatus === 'loading';
        // Let this test finish if the settling loop is unbounded.
        if (changed && shouldSwitch && redirects < 101) {
          redirects += 1;
          view.store.setActiveConversation(state.activeConversationId === 'B' ? 'C' : 'B');
        }
      });

      try {
        await act(async () => {
          await expect(view.chat.setActiveConversation('B')).rejects.toThrow(
            'The active conversation changed more than 100 times during one switch.',
          );
        });
      } finally {
        unsubscribe();
      }
      expect(redirects).toBe(100);
      expect(view.requested()).toEqual([]);
      expect(view.store.state).toMatchObject({ historyStatus: 'idle', isLoadingHistory: false });

      const activeId = view.store.state.activeConversationId;
      await act(async () => view.chat.setActiveConversation(activeId));
      expect(view.requested()).toEqual([activeId]);
      expect(view.store.state).toMatchObject({
        activeConversationId: activeId,
        historyStatus: 'loaded',
        isLoadingHistory: false,
      });
    },
  );

  it('discards the last pending page after giving up even if its conversation is reopened', async () => {
    let resolvePage!: (result: ChatListMessagesResult) => void;
    const pendingPage = new Promise<ChatListMessagesResult>((resolve) => {
      resolvePage = resolve;
    });
    let redirects = 0;
    let lastId: string | undefined;
    const view = setup({
      initialActiveConversationId: 'A',
      adapter: {
        listMessages: vi.fn<ListMessages>(({ conversationId }) => {
          if (conversationId !== 'A' && redirects < 100) {
            redirects += 1;
            lastId = conversationId;
            view.store.setActiveConversation(conversationId === 'B' ? 'C' : 'B');
            if (redirects === 100) {
              return pendingPage;
            }
          }
          return Promise.resolve(page(conversationId));
        }),
      },
    });
    await view.settle();
    view.store.subscribe((state) => {
      if (redirects === 100 && state.historyStatus === 'idle') {
        view.store.setActiveConversation(lastId);
      }
    });

    await act(async () => {
      await expect(view.chat.setActiveConversation('B')).rejects.toThrow(
        'The active conversation changed more than 100 times during one switch.',
      );
    });
    expect(view.requested()).toHaveLength(100);
    expect(lastId).toBe('C');
    expect(view.store.state.activeConversationId).toBe('C');

    await act(async () => resolvePage(page('C')));
    expect(view.store.state).toMatchObject({
      activeConversationId: 'C',
      historyStatus: 'idle',
      isLoadingHistory: false,
      messageIds: [],
    });
  });

  it('rejects a nested action when a store switch resets messages and the callback throws', async () => {
    let inner: Promise<void> | undefined;
    const view = setup({
      initialActiveConversationId: 'A',
      onMessagesChange: (messages) => {
        if (messages.length === 0 && !inner) {
          inner = view.chat.setActiveConversation('C');
          throw new Error('reset');
        }
      },
    });
    await view.settle();

    await act(async () => {
      expect(() => view.store.setActiveConversation('B')).not.toThrow();
      await expect(inner).rejects.toThrow('reset');
    });
    expect(view.requested()).toEqual(['C']);
  });

  it('rethrows the first callback error after a nested store switch returns', async () => {
    let returned = false;
    let didSwitch = false;
    const view = setup({
      initialActiveConversationId: 'A',
      onActiveConversationChange: (id) => {
        if (id === 'B') {
          throw new Error('first');
        }
      },
      onMessagesChange: (messages) => {
        if (messages.length === 0 && !didSwitch) {
          didSwitch = true;
          view.store.setActiveConversation('C');
          returned = true;
        }
      },
    });
    await view.settle();

    await act(async () => {
      expect(() => view.store.setActiveConversation('B')).toThrow('first');
    });
    expect(returned).toBe(true);
    expect(view.requested()).toEqual(['C']);
  });

  it('rethrows `undefined` when the active conversation callback throws before `adapter.stop()`', async () => {
    const view = setup({
      initialActiveConversationId: 'A',
      onActiveConversationChange: (id) => {
        if (id === 'B') {
          // eslint-disable-next-line no-throw-literal -- Exercise preservation of the first thrown value.
          throw undefined;
        }
      },
    });
    await view.settle();
    await view.stream();
    view.adapter.stop.mockImplementationOnce(() => {
      throw new Error('later');
    });
    const onCatch = vi.fn();

    await act(async () => {
      try {
        view.store.setActiveConversation('B');
      } catch (error) {
        onCatch(error);
      }
    });

    expect(onCatch).toHaveBeenCalledExactlyOnceWith(undefined);
    expect(view.adapter.stop).toHaveBeenCalledTimes(1);
    expect(view.requested()).toEqual(['B']);
  });

  it.each(['messageIds', 'isLoadingHistory', 'historyStatus'] as const)(
    'loads the conversation and rejects when a subscriber to `%s` throws as the load starts',
    async (key) => {
      const view = setup({ initialActiveConversationId: 'A' });
      await view.settle();
      let previous = view.store.state[key];
      let didThrow = false;
      view.store.subscribe((state) => {
        const isChanged = state[key] !== previous;
        previous = state[key];
        if (isChanged && !didThrow) {
          didThrow = true;
          throw new Error('Boom');
        }
      });
      await act(async () => {
        await expect(view.chat.setActiveConversation('B')).rejects.toThrow('Boom');
      });
      expect(view.requested()).toEqual(['B']);
      expect(view.store.state).toMatchObject({
        messageIds: ['B-1'],
        historyStatus: 'loaded',
        isLoadingHistory: false,
      });
    },
  );

  it.each(['messageIds', 'isLoadingHistory', 'historyStatus'] as const)(
    'rejects and loads the final conversation when a subscriber to `%s` switches and throws',
    async (key) => {
      const view = setup({
        initialActiveConversationId: 'A',
        onActiveConversationChange: (id) => {
          if (id === 'C') {
            throw new Error('Boom');
          }
        },
      });
      await view.settle();
      let previous = view.store.state[key];
      view.store.subscribe((state) => {
        const isChanged = state[key] !== previous;
        previous = state[key];
        if (isChanged && state.activeConversationId === 'B') {
          view.store.setActiveConversation('C');
        }
      });
      await act(async () => {
        await expect(view.chat.setActiveConversation('B')).rejects.toThrow('Boom');
      });
      expect(view.requested()).toEqual(['C']);
      expect(view.store.state.messageIds).toEqual(['C-1']);
    },
  );

  it('stops an adopted reply when a subscriber switches and throws as it is adopted (pin)', async () => {
    const view = setup();
    await view.settle();
    await view.stream();
    act(() => view.emit({ type: 'conversation-added', conversation: { id: 'new' } }));
    let didSwitch = false;
    view.store.subscribe((state) => {
      if (!didSwitch && state.streamingConversationId === 'new') {
        didSwitch = true;
        view.store.setActiveConversation('C');
        throw new Error('Boom');
      }
    });

    await act(async () => {
      await expect(view.chat.setActiveConversation('new')).rejects.toThrow('Boom');
    });
    expect(view.signals[0].aborted).toBe(true);
    expect(view.adapter.stop).toHaveBeenCalledTimes(1);
    expect(view.requested()).toEqual(['C']);
    expect(view.store.state.messageIds).toEqual(['C-1']);
  });

  it('keeps an adopted reply when a subscriber throws as it is adopted', async () => {
    const view = setup();
    await view.settle();
    await view.stream();
    act(() => view.emit({ type: 'conversation-added', conversation: { id: 'new' } }));
    let didThrow = false;
    view.store.subscribe((state) => {
      if (!didThrow && state.streamingConversationId === 'new') {
        didThrow = true;
        throw new Error('Boom');
      }
    });

    await act(async () => {
      await expect(view.chat.setActiveConversation('new')).rejects.toThrow('Boom');
    });
    expect(view.store.state.activeConversationId).toBe('new');
    expect(view.signals[0].aborted).toBe(false);
    expect(view.requested()).toEqual([]);
    expect(view.store.state.messagesById.reply.conversationId).toBe('new');
  });

  it('loads the conversation `onMessagesChange` opens before it throws as a removed thread is cleared (pin)', async () => {
    let didThrow = false;
    const view = setup({
      initialConversations: [{ id: 'A' }, { id: 'B' }],
      initialActiveConversationId: 'A',
      onMessagesChange: (messages) => {
        if (messages.length === 0 && !didThrow) {
          didThrow = true;
          view.store.setActiveConversation('B');
          throw new Error('Boom');
        }
      },
    });
    await view.settle();

    await act(async () => {
      expect(() => view.emit({ type: 'conversation-removed', conversationId: 'A' })).toThrow(
        'Boom',
      );
    });
    expect(view.requested()).toEqual(['B']);
    expect(view.store.state.messageIds).toEqual(['B-1']);
  });

  it('waits for its own page when another switch follows a nested one', async () => {
    const onNestedResolve = vi.fn();
    const view = setup({
      initialActiveConversationId: 'A',
      onActiveConversationChange: (id) => {
        if (id === 'B') {
          void view.chat.setActiveConversation('C').then(onNestedResolve);
        }
      },
      adapter: {
        listMessages: vi.fn<ListMessages>(({ conversationId }) =>
          conversationId === 'D' ? new Promise(() => {}) : Promise.resolve(page(conversationId)),
        ),
      },
    });
    await view.settle();

    await act(async () => {
      const outer = view.chat.setActiveConversation('B');
      view.store.setActiveConversation('D');
      await outer;
    });
    expect(onNestedResolve).toHaveBeenCalledTimes(1);
    expect(view.requested()).toEqual(['C', 'D']);
  });

  it.each([
    ['store', 'settles'],
    ['action', 'settles'],
    ['action', 'is replaced'],
  ] as const)(
    'waits without inheriting the earlier error when the %s switches back and the page %s',
    async (route, outcome) => {
      let resolvePage!: (result: ChatListMessagesResult) => void;
      const pendingPage = new Promise<ChatListMessagesResult>((resolve) => {
        resolvePage = resolve;
      });
      let isFirstB = true;
      const view = setup({
        initialActiveConversationId: 'A',
        onActiveConversationChange: (id) => {
          if (id === 'B' && isFirstB) {
            isFirstB = false;
            throw new Error('prior');
          }
          if (id === 'C') {
            view.store.setActiveConversation('B');
          }
        },
        adapter: {
          listMessages: vi.fn<ListMessages>(({ conversationId }) =>
            conversationId === 'B' ? pendingPage : Promise.resolve(page(conversationId)),
          ),
        },
      });
      await view.settle();
      const onResolve = vi.fn();
      const onReject = vi.fn();

      await act(async () => {
        const first = expect(view.chat.setActiveConversation('B')).rejects.toThrow('prior');
        if (route === 'store') {
          view.store.setActiveConversation('C');
        } else {
          void view.chat.setActiveConversation('C').then(onResolve, onReject);
        }
        await first;
      });
      expect(view.requested()).toEqual(['B']);
      expect(view.store.state.historyStatus).toBe('loading');
      expect(onResolve).not.toHaveBeenCalled();
      expect(onReject).not.toHaveBeenCalled();

      await act(async () => {
        if (outcome === 'settles') {
          resolvePage(page('B'));
        } else {
          view.store.setActiveConversation('D');
        }
      });
      expect(view.store.state.historyStatus).toBe('loaded');
      expect(onReject).not.toHaveBeenCalled();
      expect(onResolve).toHaveBeenCalledTimes(route === 'action' ? 1 : 0);
    },
  );

  it('resolves when another conversation is opened as its page is applied', async () => {
    const view = setup({
      initialActiveConversationId: 'A',
      adapter: {
        listMessages: vi.fn<ListMessages>(({ conversationId }) =>
          conversationId === 'C' ? new Promise(() => {}) : Promise.resolve(page(conversationId)),
        ),
      },
    });
    await view.settle();
    view.store.subscribe((state) => {
      if (state.activeConversationId === 'B' && state.messageIds.includes('B-1')) {
        view.store.setActiveConversation('C');
      }
    });
    await act(async () => {
      await view.chat.setActiveConversation('B');
    });
    expect(view.store.state).toMatchObject({
      activeConversationId: 'C',
      historyStatus: 'loading',
      isLoadingHistory: true,
    });
  });

  it('stops a reply `onActiveConversationChange` starts for a conversation it then leaves', async () => {
    const view = setup({
      initialActiveConversationId: 'A',
      onActiveConversationChange: (id) => {
        if (id === 'B') {
          void view.chat.sendMessage({ parts: [{ type: 'text', text: 'x' }] });
          view.store.setActiveConversation('A');
        }
      },
    });
    await view.settle();

    await act(async () => view.store.setActiveConversation('B'));
    expect(view.signals[0].aborted).toBe(true);
    expect(view.adapter.stop).toHaveBeenCalledTimes(1);
    expect(view.requested()).toEqual(['A']);
    expect(view.store.state).toMatchObject({ messageIds: ['A-1'], isStreaming: false });
  });

  it('keeps a reply `onActiveConversationChange` starts after it switches back (pin)', async () => {
    const view = setup({
      initialActiveConversationId: 'A',
      onActiveConversationChange: (id) => {
        if (id === 'B') {
          view.store.setActiveConversation('A');
          void view.chat.sendMessage({ parts: [{ type: 'text', text: 'x' }] });
        }
      },
    });
    await view.settle();

    await act(async () => view.store.setActiveConversation('B'));
    await waitFor(() => expect(view.store.state.messageIds).toContain('reply'));
    expect(view.signals[0].aborted).toBe(false);
    expect(view.requested()).toEqual([]);
  });

  it.each(routeNames)(
    'settles a new chat reply when the callback redirects to another added conversation (%s)',
    async (route) => {
      const view = setup({
        onActiveConversationChange: (id) => {
          if (id === 'new') {
            view.store.setActiveConversation('C');
          }
        },
      });
      await view.settle();
      await view.stream();
      act(() => {
        view.emit({ type: 'conversation-added', conversation: { id: 'new' } });
        view.emit({ type: 'conversation-added', conversation: { id: 'C' } });
      });

      await act(async () => routes[route](view, 'new'));
      // The action keeps the reply for `new` before the callback runs, so `C` can't take it over.
      const isKept = route === 'store';
      expect(view.signals[0].aborted).toBe(!isKept);
      expect(view.requested()).toEqual(isKept ? [] : ['C']);
      expect(view.store.state.streamingConversationId).toBe(isKept ? 'C' : undefined);
      expect(
        Object.values(view.store.state.messagesById).map((message) => message.conversationId),
      ).toEqual(isKept ? ['C', 'C'] : ['C']);
    },
  );

  it.each(routeNames)(
    'decides whether to keep a reply whose destination the callback adds (%s)',
    async (route) => {
      const view = setup({
        onActiveConversationChange: (id) => {
          if (id === 'B') {
            view.store.addConversation({ id: 'B' });
          }
        },
      });
      await view.settle();
      await view.stream();

      await act(async () => routes[route](view, 'B'));
      // The action decides before the callback, when `B` isn't in the list yet.
      const isKept = route === 'store';
      expect(view.signals[0].aborted).toBe(!isKept);
      expect(view.adapter.stop).toHaveBeenCalledTimes(isKept ? 0 : 1);
      expect(view.requested()).toEqual(isKept ? [] : ['B']);
      expect(
        Object.values(view.store.state.messagesById).map((message) => message.conversationId),
      ).toEqual(isKept ? ['B', 'B'] : ['B']);
    },
  );

  it.each([
    [false, 1, ['B', 'B']],
    [true, 1, ['B', 'B', 'B']],
    [true, 2, ['A', 'B', 'B']],
    [true, undefined, ['A', 'A']],
  ])(
    'keeps the mount request counts (Strict Mode: %s, switch in effect run: %s, pin)',
    async (isStrict, switchRun, expected) => {
      const listMessages = vi.fn<ListMessages>(async ({ conversationId }) => page(conversationId));
      const adapter = { sendMessage: async () => new ReadableStream(), listMessages };
      let runCount = 0;
      function Child() {
        const { setActiveConversation } = useChat();
        React.useEffect(() => {
          runCount += 1;
          if (runCount === switchRun) {
            void setActiveConversation('B');
          }
        }, [setActiveConversation]);
        return null;
      }
      const Mode = isStrict ? React.StrictMode : React.Fragment;
      render(
        <Mode>
          <ChatProvider adapter={adapter} initialActiveConversationId="A">
            <Child />
          </ChatProvider>
        </Mode>,
      );
      await waitFor(() => expect(runCount).toBe(isStrict ? 2 : 1));
      expect(listMessages.mock.calls.map(([input]) => input.conversationId)).toEqual(expected);
    },
  );

  it('loads history after an app cancels the first mount request in Strict Mode', async () => {
    const requested: string[] = [];
    const onError = vi.fn();
    let store!: ReturnType<typeof useChatStore>;
    function Child() {
      store = useChatStore();
      return null;
    }
    function App() {
      const latest = React.useRef<AbortController | null>(null);
      React.useEffect(() => () => latest.current?.abort(), []);
      const adapter = React.useMemo<ChatAdapter>(
        () => ({
          sendMessage: async () => new ReadableStream(),
          async listMessages({ conversationId }) {
            requested.push(conversationId);
            const controller = new AbortController();
            latest.current = controller;
            await Promise.resolve();
            if (controller.signal.aborted) {
              throw new Error('cancelled');
            }
            return page(conversationId);
          },
        }),
        [],
      );
      return (
        <ChatProvider adapter={adapter} initialActiveConversationId="A" onError={onError}>
          <Child />
        </ChatProvider>
      );
    }

    render(
      <React.StrictMode>
        <App />
      </React.StrictMode>,
    );

    await waitFor(() => expect(store.state.historyStatus).toBe('loaded'));
    expect(requested).toEqual(['A', 'A']);
    expect(store.state).toMatchObject({ error: null, messageIds: ['A-1'] });
    expect(onError).not.toHaveBeenCalled();
  });

  it('can request an intermediate conversation while Strict Mode remounts the provider', async () => {
    const listMessages = vi.fn<ListMessages>(async ({ conversationId }) => page(conversationId));
    const adapter = { sendMessage: async () => new ReadableStream(), listMessages };
    let runCount = 0;
    let store: ReturnType<typeof useChatStore>;
    function Child() {
      const { setActiveConversation } = useChat();
      store = useChatStore();
      React.useEffect(() => {
        runCount += 1;
        // The provider's subscriptions are detached during the second run.
        if (runCount === 2) {
          void setActiveConversation('B');
        }
      }, [setActiveConversation]);
      return null;
    }
    render(
      <React.StrictMode>
        <ChatProvider
          adapter={adapter}
          initialActiveConversationId="A"
          onActiveConversationChange={(id) => {
            if (id === 'B') {
              store.setActiveConversation('C');
            }
          }}
        >
          <Child />
        </ChatProvider>
      </React.StrictMode>,
    );
    await waitFor(() => expect(store.state.messageIds).toEqual(['C-1']));
    // The mount effect always loads the active conversation, so it requests C again.
    expect(listMessages.mock.calls.map(([input]) => input.conversationId)).toEqual([
      'A',
      'B',
      'C',
      'C',
    ]);
  });

  describe('stopping before the destination is published', () => {
    const leave = {
      action: (view: View) => void view.chat.setActiveConversation('B'),
      removal: (view: View) => view.emit({ type: 'conversation-removed', conversationId: 'A' }),
    };
    const both = ['action', 'removal'] as const;
    const conversations = [{ id: 'A' }, { id: 'B' }, { id: 'C' }];

    it.each(both)(
      'stops the reply before it publishes the id and calls the callback (%s)',
      async (route) => {
        const log: string[] = [];
        const view = setup({
          initialConversations: conversations,
          initialActiveConversationId: 'A',
          onActiveConversationChange: (id) => log.push(`callback ${id}`),
        });
        await view.settle();
        await view.stream();
        const active = () => view.store.state.activeConversationId;
        view.signals[0].addEventListener('abort', () => log.push(`abort ${active()}`));
        view.adapter.stop.mockImplementation(() => log.push(`stop ${active()}`));
        await act(async () => leave[route](view));
        expect(log).toEqual([
          'abort A',
          'stop A',
          `callback ${route === 'action' ? 'B' : undefined}`,
        ]);
      },
    );

    it.each(
      both.flatMap((route) =>
        (['no scope', 'scope', 'after stopStreaming()'] as const).flatMap((variant) =>
          (['uncontrolled', 'controlled'] as const).map((mode) => [route, variant, mode] as const),
        ),
      ),
    )(
      'stops the reply left and keeps the stream the callback installs (%s, %s, %s)',
      async (route, variant, mode) => {
        const replacement = new AbortController();
        const view = setup({
          initialConversations: conversations,
          initialActiveConversationId: 'A',
          ...(mode === 'controlled' ? { messages: page('A').messages } : {}),
          onActiveConversationChange: (id) => {
            if (variant === 'after stopStreaming()') {
              view.chat.stopStreaming();
            }
            view.store.setActiveStreamAbortController(replacement);
            if (variant === 'scope') {
              view.store.setStreaming(true, id);
            }
          },
        });
        await view.settle();
        await act(async () => {
          void view.chat.sendMessage({ parts: [{ type: 'text', text: 'x' }] });
        });
        await act(async () => leave[route](view));
        expect(view.signals[0].aborted).toBe(true);
        expect(replacement.signal.aborted).toBe(false);
      },
    );

    it.each(
      both.flatMap((route) =>
        routeNames.flatMap((inner) =>
          (['idle', 'streaming'] as const).map((state) => [route, inner, state] as const),
        ),
      ),
    )(
      'stops the stream the callback installs when it then redirects (%s, %s, %s)',
      async (route, inner, state) => {
        const replacement = new AbortController();
        const view = setup({
          initialConversations: conversations,
          initialActiveConversationId: 'A',
          onActiveConversationChange: (id) => {
            if (id !== 'C') {
              view.store.setActiveStreamAbortController(replacement);
              view.store.setStreaming(true, id ?? 'gone');
              routes[inner](view, 'C');
            }
          },
        });
        await view.settle();
        if (state === 'streaming') {
          await view.stream();
        }
        await act(async () => leave[route](view));
        expect(replacement.signal.aborted).toBe(true);
        expect(view.requested()).toEqual(['C']);
      },
    );

    it.each(['idle', 'streaming'] as const)(
      'opens the destination when stop() removes the conversation left (%s)',
      async (state) => {
        const onActiveConversationChange = vi.fn();
        const view = setup({
          initialConversations: conversations,
          initialActiveConversationId: 'A',
          onActiveConversationChange,
        });
        await view.settle();
        if (state === 'streaming') {
          await view.stream();
        }
        view.adapter.stop.mockImplementationOnce(() =>
          view.emit({ type: 'conversation-removed', conversationId: 'A' }),
        );
        await act(async () => {
          await view.chat.setActiveConversation('B');
        });
        expect(onActiveConversationChange.mock.calls).toEqual([[undefined], ['B']]);
        expect(view.store.state.activeConversationId).toBe('B');
        expect(view.requested()).toEqual(['B']);
        expect(view.store.state.messageIds).toEqual(['B-1']);
      },
    );

    it('stops a reply that stop() starts before it opens another conversation', async () => {
      let started: AbortController | null = null;
      const view = setup({
        initialConversations: conversations,
        initialActiveConversationId: 'A',
      });
      await view.settle();
      view.adapter.stop.mockImplementationOnce(() => {
        void view.chat.sendMessage({ parts: [{ type: 'text', text: 'x' }] });
        started = view.store.state.activeStreamAbortController;
        void view.chat.setActiveConversation('C');
      });
      await act(async () => {
        await view.chat.setActiveConversation('B');
      });
      expect(started).not.toBe(null);
      expect(started!.signal.aborted).toBe(true);
      expect(view.store.state.activeConversationId).toBe('C');
      expect(view.requested()).toEqual(['C']);
    });

    it('stops a reply the callback starts for a conversation that stop() opened', async () => {
      let started: AbortController | null = null;
      const view = setup({
        initialConversations: [...conversations, { id: 'D' }],
        initialActiveConversationId: 'A',
        onActiveConversationChange: (id) => {
          if (id === 'C') {
            void view.chat.sendMessage({ parts: [{ type: 'text', text: 'x' }] });
            started = view.store.state.activeStreamAbortController;
            void view.chat.setActiveConversation('D');
          }
        },
      });
      await view.settle();
      view.adapter.stop.mockImplementationOnce(() => {
        void view.chat.setActiveConversation('C');
      });
      await act(async () => {
        await view.chat.setActiveConversation('B');
      });
      expect(started).not.toBe(null);
      expect(started!.signal.aborted).toBe(true);
      expect(view.store.state.activeConversationId).toBe('D');
      expect(view.requested()).toEqual(['D']);
    });

    it('stops an unscoped stream the callback installs before it switches back', async () => {
      const replacement = new AbortController();
      const view = setup({
        initialConversations: conversations,
        initialActiveConversationId: 'A',
        onActiveConversationChange: (id) => {
          if (id === 'B') {
            view.store.setActiveStreamAbortController(replacement);
            view.store.setStreaming(true);
            view.store.setActiveConversation('A');
          }
        },
      });
      await view.settle();
      await act(async () => {
        await view.chat.setActiveConversation('B');
      });
      expect(replacement.signal.aborted).toBe(true);
      expect(view.store.state.activeConversationId).toBe('A');
    });

    it('opens the last destination when stop() removes every conversation left', async () => {
      const view = setup({
        initialConversations: conversations,
        initialActiveConversationId: 'A',
        onActiveConversationChange: (id) => {
          if (id === 'B') {
            void view.chat.setActiveConversation('C');
          }
        },
      });
      await view.settle();
      view.adapter.stop.mockImplementation(() => {
        const conversationId = view.store.state.activeConversationId;
        if (conversationId !== undefined) {
          view.emit({ type: 'conversation-removed', conversationId });
        }
      });
      await act(async () => {
        await view.chat.setActiveConversation('B');
      });
      expect(view.store.state.activeConversationId).toBe('C');
    });

    it('stops a reply started while stopping when the conversation left is active again', async () => {
      let started: AbortController | null = null;
      const view = setup({
        initialConversations: conversations,
        initialActiveConversationId: 'A',
        onActiveConversationChange: (id) => {
          if (id === 'C') {
            void view.chat.sendMessage({ parts: [{ type: 'text', text: 'x' }] });
            started = view.store.state.activeStreamAbortController;
            view.store.setActiveConversation('A');
          }
        },
      });
      await view.settle();
      view.adapter.stop.mockImplementationOnce(() => {
        void view.chat.setActiveConversation('C');
      });
      await act(async () => {
        await view.chat.setActiveConversation('B');
      });
      expect(started).not.toBe(null);
      expect(started!.signal.aborted).toBe(true);
      expect(view.store.state.activeConversationId).toBe('B');
      expect(view.store.state.messageIds).toEqual(['B-1']);
    });

    it('stops an unscoped stream the callback installs in place of an unscoped one', async () => {
      const previous = new AbortController();
      const replacement = new AbortController();
      const view = setup({
        initialConversations: conversations,
        initialActiveConversationId: 'A',
        onActiveConversationChange: (id) => {
          if (id === 'B') {
            view.store.setActiveStreamAbortController(replacement);
            view.store.setStreaming(true);
            view.store.setActiveConversation('A');
          }
        },
      });
      await view.settle();
      act(() => {
        view.store.setActiveStreamAbortController(previous);
        view.store.setStreaming(true);
      });
      await act(async () => {
        await view.chat.setActiveConversation('B');
      });
      expect(previous.signal.aborted).toBe(true);
      expect(replacement.signal.aborted).toBe(true);
    });

    it('keeps a reply the callback sends after stop() removed the conversation left', async () => {
      const view = setup({
        initialConversations: conversations,
        initialActiveConversationId: 'A',
        onActiveConversationChange: () => {
          void view.chat.sendMessage({ parts: [{ type: 'text', text: 'x' }] });
        },
      });
      await view.settle();
      view.adapter.stop.mockImplementationOnce(() =>
        view.emit({ type: 'conversation-removed', conversationId: 'A' }),
      );
      await act(async () => {
        await view.chat.setActiveConversation(undefined);
      });
      expect(view.signals).toHaveLength(1);
      expect(view.signals[0].aborted).toBe(false);
      expect(view.adapter.stop).toHaveBeenCalledTimes(1);
    });

    it.each(routeNames)(
      'can stop a reply the callback sends in the conversation it opens (%s)',
      async (route) => {
        const view = setup({
          initialConversations: conversations,
          initialActiveConversationId: 'A',
          onActiveConversationChange: (id) => {
            if (id === 'B') {
              void view.chat.sendMessage({ parts: [{ type: 'text', text: 'x' }] });
            }
          },
        });
        await view.settle();
        await act(async () => routes[route](view, 'B'));
        expect(view.signals).toHaveLength(1);
        expect(view.signals[0].aborted).toBe(false);

        await act(async () => {
          await view.chat.setActiveConversation('C');
        });
        expect(view.signals[0].aborted).toBe(true);
        expect(view.store.state.messageIds).toEqual(['C-1']);
      },
    );

    it('stops a reply started while stopping when the chat ends up on the destination', async () => {
      let started: AbortController | null = null;
      const view = setup({
        initialConversations: conversations,
        initialActiveConversationId: 'A',
        onActiveConversationChange: (id) => {
          if (id === 'C') {
            void view.chat.sendMessage({ parts: [{ type: 'text', text: 'x' }] });
            started = view.store.state.activeStreamAbortController;
            view.store.setActiveConversation(undefined);
          }
        },
      });
      await view.settle();
      view.adapter.stop.mockImplementationOnce(() => {
        view.emit({ type: 'conversation-removed', conversationId: 'A' });
        void view.chat.setActiveConversation('C');
      });
      await act(async () => {
        await view.chat.setActiveConversation(undefined);
      });
      expect(started).not.toBe(null);
      expect(started!.signal.aborted).toBe(true);
      expect(view.store.state.activeConversationId).toBe(undefined);
    });

    it.each(both)(
      'does not stop a stream without a controller the callback starts while idle (%s)',
      async (route) => {
        const stopsAtCallback: number[] = [];
        const view = setup({
          initialConversations: conversations,
          initialActiveConversationId: 'A',
          onActiveConversationChange: () => {
            stopsAtCallback.push(view.adapter.stop.mock.calls.length);
            view.store.setStreaming(true, 'B');
          },
        });
        await view.settle();
        await act(async () => leave[route](view));
        const expected = route === 'action' ? 1 : 0;
        expect(stopsAtCallback).toEqual([expected]);
        expect(view.adapter.stop).toHaveBeenCalledTimes(expected);
      },
    );

    it.each(both)('calls stop() when the callback ends the stream itself (%s)', async (route) => {
      const previous = new AbortController();
      const view = setup({
        initialConversations: conversations,
        initialActiveConversationId: 'A',
        onActiveConversationChange: () => {
          previous.abort();
          view.store.setActiveStreamAbortController(null);
          view.store.setStreaming(false);
        },
      });
      await view.settle();
      act(() => {
        view.store.setActiveStreamAbortController(previous);
        view.store.setStreaming(true, 'A');
      });
      await act(async () => leave[route](view));
      expect(view.adapter.stop).toHaveBeenCalledTimes(1);
    });

    it.each(
      both.flatMap((route) =>
        routeNames.flatMap((inner) =>
          (['abort', 'stop', 'clear'] as const).map((source) => [route, inner, source] as const),
        ),
      ),
    )(
      'does not publish the destination when stopping opens another conversation (%s, %s, %s)',
      async (route, inner, source) => {
        const onActiveConversationChange = vi.fn();
        const view = setup({
          initialConversations: conversations,
          initialActiveConversationId: 'A',
          onActiveConversationChange,
        });
        await view.settle();
        await view.stream();
        let didOpen = false;
        const openC = () => {
          if (!didOpen) {
            didOpen = true;
            routes[inner](view, 'C');
          }
        };
        if (source === 'abort') {
          view.signals[0].addEventListener('abort', openC);
        }
        if (source === 'stop') {
          view.adapter.stop.mockImplementation(openC);
        }
        if (source === 'clear') {
          view.store.subscribe((state) => {
            if (state.activeStreamAbortController === null) {
              openC();
            }
          });
        }
        await act(async () => leave[route](view));
        expect(onActiveConversationChange.mock.calls).toEqual([['C']]);
        expect(view.requested()).toEqual(['C']);
        expect(view.store.state.messageIds).toEqual(['C-1']);
        expect(view.adapter.stop).toHaveBeenCalledTimes(1);
      },
    );

    it('publishes and rethrows when stop() throws on a removal', async () => {
      const view = setup({ initialConversations: conversations, initialActiveConversationId: 'A' });
      await view.settle();
      await view.stream();
      view.adapter.stop.mockImplementationOnce(() => {
        throw new Error('Boom');
      });
      await act(async () => {
        expect(() => leave.removal(view)).toThrow('Boom');
      });
      expect(view.store.state).toMatchObject({ activeConversationId: undefined, messageIds: [] });
    });

    it.each(routeNames)(
      'stops a reply kept for a new conversation when the callback goes back to the new chat (%s)',
      async (inner) => {
        const view = setup({
          onActiveConversationChange: (id) => {
            if (id === 'new') {
              routes[inner](view, undefined);
            }
          },
        });
        await view.settle();
        await view.stream();
        act(() => view.emit({ type: 'conversation-added', conversation: { id: 'new' } }));
        await act(async () => {
          await view.chat.setActiveConversation('new');
        });
        expect(view.signals[0].aborted).toBe(true);
        expect(view.adapter.stop).toHaveBeenCalledTimes(1);
        expect(view.store.state).toMatchObject({ messageIds: [], isStreaming: false });
      },
    );

    it.each(both)(
      'stops the stream of a conversation the callback passed through (%s)',
      async (route) => {
        const replacement = new AbortController();
        let step = 0;
        const first = route === 'action' ? 'B' : undefined;
        const view = setup({
          initialConversations: conversations,
          initialActiveConversationId: 'A',
          onActiveConversationChange: (id) => {
            if (id === first && step === 0) {
              step = 1;
              view.store.setActiveConversation('C');
            } else if (id === 'C') {
              view.store.setActiveStreamAbortController(replacement);
              view.store.setStreaming(true, 'C');
              view.store.setActiveConversation(first);
            }
          },
        });
        await view.settle();
        await view.stream();
        await act(async () => leave[route](view));
        expect(view.signals[0].aborted).toBe(true);
        expect(replacement.signal.aborted).toBe(true);
        expect(view.store.state.activeConversationId).toBe(first);
        expect(view.requested()).toEqual(route === 'action' ? ['B'] : []);
      },
    );

    it.each(both.flatMap((route) => routeNames.map((inner) => [route, inner] as const)))(
      'stops the stream the callback installs before it switches back (%s, nested: %s)',
      async (route, inner) => {
        const replacement = new AbortController();
        const view = setup({
          initialConversations: conversations,
          initialActiveConversationId: 'A',
          onActiveConversationChange: (id) => {
            if (id !== 'A') {
              view.store.setActiveStreamAbortController(replacement);
              view.store.setStreaming(true, 'B');
              routes[inner](view, 'A');
            }
          },
        });
        await view.settle();
        await act(async () => leave[route](view));
        expect(replacement.signal.aborted).toBe(true);
        expect(view.store.state).toMatchObject({
          activeConversationId: 'A',
          isStreaming: false,
          messageIds: ['A-1'],
        });
      },
    );
  });
});
