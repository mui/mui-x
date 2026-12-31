import * as React from 'react';
import { act, createRenderer, renderHook, screen, waitFor } from '@mui/internal-test-utils';
import { describe, expect, it, vi } from 'vitest';
import type { ChatAdapter, ChatListMessagesResult } from '../adapters';
import { ChatProvider } from '../ChatProvider';
import type { ChatProviderProps } from '../ChatProvider';
import { useChatRuntimeContext } from '../internals/useChatRuntimeContext';
import type { ChatMessage } from '../types/chat-entities';
import type { ChatRealtimeEvent } from '../types/chat-realtime';
import type { ChatMessageChunk } from '../types/chat-stream';
import { useChat } from './useChat';
import { useChatStore } from './useChatStore';

// A pin passes without the change too and guards behavior it must keep.

const u1: ChatMessage = { id: 'u1', conversationId: 'c1', role: 'user', parts: [] };
const a1: ChatMessage = { id: 'a1', conversationId: 'c1', role: 'assistant', parts: [] };
const input = { id: 'x', parts: [{ type: 'text' as const, text: 'x' }] };

type ListMessages = NonNullable<ChatAdapter['listMessages']>;

interface PageRequest {
  conversationId: string;
  resolve: (result: ChatListMessagesResult) => void;
  reject: (error: Error) => void;
}

function setup({
  adapter: overrides,
  ...initialProps
}: Partial<Omit<ChatProviderProps, 'children' | 'adapter'>> & {
  adapter?: Partial<ChatAdapter>;
} = {}) {
  const pages: PageRequest[] = [];
  const streams: ReadableStreamDefaultController<ChatMessageChunk>[] = [];
  let emit: (event: ChatRealtimeEvent) => void = () => {};
  const sendMessage = vi.fn<ChatAdapter['sendMessage']>(
    async () =>
      new ReadableStream({
        start(controller) {
          streams.push(controller);
        },
      }),
  );
  const listMessages = vi.fn<ListMessages>(
    ({ conversationId }) =>
      new Promise((resolve, reject) => {
        pages.push({ conversationId, resolve, reject });
      }),
  );
  const adapter: ChatAdapter = {
    sendMessage,
    listMessages,
    subscribe: ({ onEvent }) => {
      emit = onEvent;
      return () => {};
    },
    ...overrides,
  };
  let props: Partial<ChatProviderProps> = { initialActiveConversationId: 'c1', ...initialProps };
  const view = renderHook(
    () => ({ chat: useChat(), store: useChatStore(), runtime: useChatRuntimeContext() }),
    {
      wrapper: ({ children }: React.PropsWithChildren) => (
        <ChatProvider adapter={adapter} {...props}>
          {children}
        </ChatProvider>
      ),
    },
  );

  return {
    pages,
    streams,
    sendMessage,
    get chat() {
      return view.result.current.chat;
    },
    get store() {
      return view.result.current.store;
    },
    get runtime() {
      return view.result.current.runtime;
    },
    emit: (event: ChatRealtimeEvent) => emit(event),
    unmount: view.unmount,
    setProps(next: Partial<ChatProviderProps>) {
      props = { ...props, ...next };
      view.rerender();
    },
    send: () =>
      act(async () => {
        void view.result.current.chat.sendMessage(input);
      }),
    resolve: (index: number, messages: ChatMessage[] = []) =>
      act(async () => pages[index].resolve({ messages })),
  };
}

type View = ReturnType<typeof setup>;

const actions = [
  ['sendMessage', (view: View) => view.chat.sendMessage(input)],
  ['retry', (view: View) => view.chat.retry('u1')],
  ['regenerate', (view: View) => view.chat.regenerate('a1')],
] as const;

const loadingWarning = (action: string, id = 'c1') =>
  `MUI X Chat: \`${action}()\` was ignored because the message history of conversation "${id}" is still loading.`;

describe('requests while the first page of history loads', () => {
  const { render } = createRenderer();

  it('sends with the loaded history instead of losing the message to the page', async () => {
    const view = setup();
    await expect(() => view.send()).toWarnDev(
      [
        loadingWarning('sendMessage'),
        'The adapter would receive the conversation without its earlier messages, and the loaded page would then replace the new message.',
        "Wait until `historyStatus` from `useChat()` is no longer `'loading'` before sending.",
        'See https://mui.com/x/react-chat/multi-conversation/history-and-pagination/#sending-while-the-history-loads.',
      ].join('\n'),
    );
    expect(view.sendMessage).not.toHaveBeenCalled();

    await view.resolve(0, [u1, a1]);
    await view.send();
    expect(view.sendMessage).toHaveBeenCalledTimes(1);
    expect(view.sendMessage.mock.calls[0][0].messages.map(({ id }) => id)).toEqual([
      'u1',
      'a1',
      'x',
    ]);
    expect(view.store.state.messageIds).toEqual(['u1', 'a1', 'x']);
  });

  it.each(actions)('refuses `%s()` without touching the thread', async (name, call) => {
    const view = setup({ initialMessages: [u1, a1] });
    const stateBefore = view.store.state;
    await expect(() => act(async () => call(view))).toWarnDev(loadingWarning(name));
    expect(view.store.state).toBe(stateBefore);
    expect(view.sendMessage).not.toHaveBeenCalled();

    await view.resolve(0, [u1, a1]);
    await act(async () => {
      void call(view);
    });
    expect(view.sendMessage).toHaveBeenCalledTimes(1);
  });

  it('returns `null` from `sendMessageIfIdle()`', () => {
    const view = setup();
    let result: Promise<void> | null | undefined;
    expect(() => {
      result = view.runtime.sendMessageIfIdle(input);
    }).toWarnDev(loadingWarning('sendMessage'));
    expect(result).toBe(null);
  });

  it('reports the inactive target when the active conversation is loading too', async () => {
    const view = setup();
    await expect(() =>
      act(async () => view.chat.sendMessage({ ...input, conversationId: 'c2' })),
    ).toWarnDev('`sendMessage()` was ignored because it targets conversation "c2"');
  });

  it('refuses a message sent from a mount effect, including in Strict Mode', async () => {
    const sendMessage = vi.fn<ChatAdapter['sendMessage']>();
    function Child() {
      const { sendMessage: send, historyStatus } = useChat();
      React.useEffect(() => {
        void send(input);
      }, [send]);
      return <div>{historyStatus}</div>;
    }
    expect(() => {
      render(
        <ChatProvider
          adapter={{ sendMessage, listMessages: async () => ({ messages: [u1] }) }}
          initialActiveConversationId="c1"
        >
          <Child />
        </ChatProvider>,
      );
    }).toWarnDev(loadingWarning('sendMessage'));
    expect(await screen.findByText('loaded')).not.toBe(null);
    expect(sendMessage).not.toHaveBeenCalled();
  });

  it('refuses a message with controlled messages', async () => {
    const view = setup({ messages: [u1] });
    await expect(() => view.send()).toWarnDev(loadingWarning('sendMessage'));
    expect(view.sendMessage).not.toHaveBeenCalled();
    await view.resolve(0, [u1]);
    await view.send();
    expect(view.sendMessage).toHaveBeenCalledTimes(1);
  });

  it('keeps refusing when the page of a conversation left earlier arrives', async () => {
    const view = setup();
    await act(async () => {
      void view.chat.setActiveConversation('c2');
    });
    await view.resolve(0, [u1]);
    await expect(() => view.send()).toWarnDev(loadingWarning('sendMessage', 'c2'));
    await view.resolve(1);
    await view.send();
    expect(view.sendMessage).toHaveBeenCalledTimes(1);
  });

  it('keeps refusing after switching away and back until the latest page arrives', async () => {
    const view = setup();
    await act(async () => {
      void view.chat.setActiveConversation('c2');
      void view.chat.setActiveConversation('c1');
    });
    expect(view.pages.map(({ conversationId }) => conversationId)).toEqual(['c1', 'c2', 'c1']);
    await view.resolve(0, [u1]);
    await view.resolve(1);
    await expect(() => view.send()).toWarnDev(loadingWarning('sendMessage'));
    await view.resolve(2, [u1]);
    await view.send();
    expect(view.sendMessage).toHaveBeenCalledTimes(1);
  });

  it('keeps a reply to a new conversation when a page requested before its removal arrives', async () => {
    const view = setup({ initialConversations: [{ id: 'c1' }] });
    await act(async () => view.emit({ type: 'conversation-removed', conversationId: 'c1' }));
    await view.send();
    await act(async () =>
      view.streams[0].enqueue({ type: 'start', messageId: 'reply', conversationId: 'c1' }),
    );
    await act(async () => view.chat.setActiveConversation('c1'));
    expect(view.pages).toHaveLength(1);
    expect(view.chat.isStreaming).toBe(true);

    await view.resolve(0, [u1]);
    expect(view.store.state.messageIds).toEqual(['x', 'reply']);
    expect(view.chat.historyStatus).toBe('idle');
  });

  it('accepts requests after a callback adopts a new conversation while another one loads', async () => {
    const view: View = setup({
      messages: [],
      onActiveConversationChange: (id) => {
        if (id === undefined) {
          void view.chat.sendMessage(input);
          view.store.addConversation({ id: 'c-new' });
          view.store.setActiveConversation('c-new');
        }
      },
    });
    await act(async () => {
      void view.chat.setActiveConversation(undefined);
    });
    expect(view.chat.activeConversationId).toBe('c-new');
    expect(view.pages).toHaveLength(1);
    expect(view.chat.isStreaming).toBe(true);
    expect(view.chat.isLoadingHistory).toBe(false);

    await view.resolve(0, [u1]);
    expect(view.chat.historyStatus).toBe('idle');
    await act(async () => {
      view.streams[0].enqueue({ type: 'start', messageId: 'reply' });
      view.streams[0].enqueue({ type: 'finish', messageId: 'reply' });
      view.streams[0].close();
    });
    await view.send();
    expect(view.sendMessage).toHaveBeenCalledTimes(2);
  });

  describe('pins', () => {
    it.each(actions)('accepts `%s()` after a failed first page', async (_, call) => {
      const view = setup({ initialMessages: [u1, a1] });
      await act(async () => view.pages[0].reject(new Error('offline')));
      expect(view.chat.historyStatus).toBe('error');
      await act(async () => {
        void call(view);
      });
      expect(view.sendMessage).toHaveBeenCalledTimes(1);
    });

    it('accepts requests after `listMessages()` throws synchronously', async () => {
      const view = setup({
        adapter: {
          listMessages: () => {
            throw new Error('offline');
          },
        },
      });
      await waitFor(() => expect(view.chat.historyStatus).toBe('error'));
      await view.send();
      expect(view.sendMessage).toHaveBeenCalledTimes(1);
    });

    it.each([
      ['without `listMessages`', { adapter: { listMessages: undefined } }],
      ['in the new chat', { initialActiveConversationId: undefined }],
    ])('accepts requests %s', async (_, params) => {
      const view = setup(params);
      await view.send();
      expect(view.sendMessage).toHaveBeenCalledTimes(1);
    });

    it.each([
      ['uncontrolled', undefined],
      ['controlled', []],
    ])('accepts requests in a new chat opened during a load (%s messages)', async (_, messages) => {
      const view = setup({ messages });
      await act(async () => {
        void view.chat.setActiveConversation(undefined);
      });
      await view.send();
      expect(view.sendMessage).toHaveBeenCalledTimes(1);
    });

    it('accepts a message sent from the callback that opens the new chat during a load', async () => {
      const view: View = setup({
        messages: [],
        onActiveConversationChange: (id) => {
          if (id === undefined) {
            void view.chat.sendMessage(input);
          }
        },
      });
      await act(async () => {
        void view.chat.setActiveConversation(undefined);
      });
      expect(view.sendMessage).toHaveBeenCalledTimes(1);
      expect(view.chat.isStreaming).toBe(true);
    });

    it('accepts a message after awaiting `setActiveConversation()`', async () => {
      const view = setup({
        adapter: { listMessages: async () => ({ messages: [a1] }) },
      });
      await act(async () => {
        await view.chat.setActiveConversation('c2');
        void view.chat.sendMessage(input);
      });
      expect(view.sendMessage).toHaveBeenCalledTimes(1);
    });

    it('ends the loading status when the page arrives after unmount', async () => {
      const view = setup();
      const { store } = view;
      view.unmount();
      await view.resolve(0, [u1]);
      expect(store.state.historyStatus).toBe('loaded');
    });

    it('accepts requests while older messages load', async () => {
      const view = setup();
      await act(async () => view.pages[0].resolve({ messages: [u1], cursor: 'k', hasMore: true }));
      await act(async () => {
        void view.chat.loadMoreHistory();
      });
      expect(view.chat.isLoadingHistory).toBe(true);
      expect(view.chat.historyStatus).toBe('loaded');
      await view.send();
      expect(view.sendMessage).toHaveBeenCalledTimes(1);
    });

    it('accepts requests after a switch gives up', async () => {
      const view = setup();
      let previous = view.store.state.historyStatus;
      const unsubscribe = view.store.subscribe(({ historyStatus, activeConversationId }) => {
        const hasChanged = historyStatus !== previous;
        previous = historyStatus;
        if (hasChanged && historyStatus === 'loading') {
          view.store.setActiveConversation(activeConversationId === 'c2' ? 'c3' : 'c2');
        }
      });
      await act(async () => {
        await expect(view.chat.setActiveConversation('c2')).rejects.toThrow('more than 100 times');
      });
      unsubscribe();
      expect(view.chat.historyStatus).toBe('idle');
      await view.send();
      expect(view.sendMessage).toHaveBeenCalledTimes(1);
    });

    it('does not stop a reply that already streams when a load starts', async () => {
      const view: View = setup({
        onActiveConversationChange: (id) => {
          if (id === 'c2') {
            void view.chat.sendMessage(input);
          }
        },
      });
      await view.resolve(0, [u1]);
      await act(async () => {
        void view.chat.setActiveConversation('c2');
      });
      expect(view.chat.historyStatus).toBe('loading');
      expect(view.chat.isStreaming).toBe(true);
      expect(view.sendMessage.mock.calls[0][0].signal.aborted).toBe(false);
    });
  });
});
