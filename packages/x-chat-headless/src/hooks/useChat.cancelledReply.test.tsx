import * as React from 'react';
import { act, renderHook } from '@mui/internal-test-utils';
import { describe, expect, it, vi } from 'vitest';
import type { ChatAdapter } from '../adapters';
import { ChatProvider } from '../ChatProvider';
import type { ChatProviderProps } from '../ChatProvider';
import type { ChatOnFinishPayload } from '../types';
import type { ChatMessage } from '../types/chat-entities';
import type { ChatRealtimeEvent } from '../types/chat-realtime';
import type { ChatMessageChunk } from '../types/chat-stream';
import { useChat } from './useChat';
import { useChatStore } from './useChatStore';

// A pin passes without the change too and guards behavior it must keep.

type SendMessage = ChatAdapter['sendMessage'];

const parts = [{ type: 'text' as const, text: 'x' }];
const tick = () =>
  act(async () => {
    await new Promise((resolve) => {
      setTimeout(resolve, 0);
    });
  });

function setup({
  adapter: overrides,
  ...props
}: Partial<Omit<ChatProviderProps, 'children' | 'adapter'>> & {
  adapter?: Partial<ChatAdapter>;
} = {}) {
  const streams: ReadableStreamDefaultController<ChatMessageChunk>[] = [];
  let emit: (event: ChatRealtimeEvent) => void = () => {};
  // Replies are named r1, r2… in the order their streams are created.
  const reply = () =>
    new ReadableStream<ChatMessageChunk>({
      start(controller) {
        streams.push(controller);
        controller.enqueue({ type: 'start', messageId: `r${streams.length}` });
        controller.enqueue({ type: 'text-start', id: 't' });
        controller.enqueue({ type: 'text-delta', id: 't', delta: 'Hi' });
      },
    });
  const sendMessage = vi.fn<SendMessage>(overrides?.sendMessage ?? (async () => reply()));
  const adapter: ChatAdapter = {
    subscribe: ({ onEvent }) => {
      emit = onEvent;
      return () => {};
    },
    ...overrides,
    sendMessage,
  };
  const view = renderHook(() => ({ chat: useChat(), store: useChatStore() }), {
    wrapper: ({ children }: React.PropsWithChildren) => (
      <ChatProvider
        adapter={adapter}
        initialActiveConversationId="A"
        streamFlushInterval={0}
        {...props}
      >
        {children}
      </ChatProvider>
    ),
  });
  return {
    sendMessage,
    streams,
    reply,
    unmount: view.unmount,
    emit: (event: ChatRealtimeEvent) => emit(event),
    get chat() {
      return view.result.current.chat;
    },
    get store() {
      return view.result.current.store;
    },
    async run(callback: () => void) {
      act(callback);
      await tick();
    },
    async send(id: string) {
      act(() => void view.result.current.chat.sendMessage({ id, parts }));
      await tick();
    },
    async finish(index: number) {
      streams[index].enqueue({ type: 'finish', messageId: `r${index + 1}` });
      await tick();
    },
  };
}
type View = ReturnType<typeof setup>;

const routes = {
  action: (view: View) => void view.chat.setActiveConversation('B'),
  store: (view: View) => view.store.setActiveConversation('B'),
  removal: (view: View) => {
    view.emit({ type: 'conversation-removed', conversationId: 'A' });
    view.store.setActiveConversation('B');
  },
};

// What the second request and the store look like; `aloneInB` when nothing of the first reply is left.
function secondReply({ sendMessage, store }: View) {
  const [request] = sendMessage.mock.calls[1] ?? [];
  const { isStreaming, streamingConversationId, error, messageIds } = store.state;
  return {
    requests: sendMessage.mock.calls.length,
    sentTo: request?.conversationId,
    sentIds: request?.messages.map(({ id }) => id),
    isStreaming,
    streamingConversationId,
    error,
    firstId: messageIds[0],
    messageCount: messageIds.length,
  };
}
const aloneInB = {
  requests: 2,
  sentTo: 'B',
  sentIds: ['u2'],
  isStreaming: true,
  streamingConversationId: 'B',
  error: null,
  firstId: 'u2',
  messageCount: 2,
};

// `onFinish` that settles for an aborted reply only when the test says so.
function pendingFinish() {
  const settle: Array<() => void> = [];
  const onFinish = ({ isAbort }: ChatOnFinishPayload) =>
    isAbort
      ? new Promise<void>((resolve) => {
          settle.push(resolve);
        })
      : undefined;
  return { settle, onFinish: onFinish as ChatProviderProps['onFinish'] };
}

describe('sending after a reply was cancelled', () => {
  it.each(['action', 'store', 'removal'] as const)(
    'sends in the handler that leaves the streaming conversation (%s)',
    async (route) => {
      const view = setup();
      await view.send('u1');
      await view.run(() => {
        routes[route](view);
        void view.chat.sendMessage({ id: 'u2', parts });
      });
      expect(secondReply(view)).toEqual(aloneInB);
      await view.finish(1);
      expect(view.store.state.isStreaming).toBe(false);
      expect(view.store.state.messagesById.u2.status).toBe('sent');
      expect(view.store.state.messagesById.r2.status).toBe('sent');
    },
  );

  it('sends after awaiting the switch', async () => {
    const view = setup();
    await view.send('u1');
    await act(async () => {
      await view.chat.setActiveConversation('B');
      void view.chat.sendMessage({ id: 'u2', parts });
    });
    await tick();
    expect(secondReply(view)).toEqual(aloneInB);
  });

  it.each(['resolves', 'rejects'] as const)(
    'sends while an adapter that ignores the signal is pending, and nothing changes when it %s',
    async (how) => {
      let settle!: { resolve: (stream: ReadableStream) => void; reject: (error: Error) => void };
      const view: View = setup({
        adapter: {
          sendMessage: ({ conversationId }) =>
            conversationId === 'A'
              ? new Promise((resolve, reject) => {
                  settle = { resolve, reject };
                })
              : Promise.resolve(view.reply()),
        },
      });
      await view.send('u1');
      await view.run(() => routes.action(view));
      await view.send('u2');
      expect(secondReply(view)).toEqual(aloneInB);
      if (how === 'resolves') {
        settle.resolve(view.reply());
      } else {
        settle.reject(new Error('late'));
      }
      await tick();
      expect(secondReply(view)).toEqual(aloneInB);
    },
  );

  it('sends while `onToolCall` of the cancelled reply is pending', async () => {
    let finishTool!: () => void;
    const view = setup({
      onToolCall: () =>
        new Promise<void>((resolve) => {
          finishTool = resolve;
        }),
    });
    await view.send('u1');
    view.streams[0].enqueue({
      type: 'tool-input-start',
      toolCallId: 'c',
      toolName: 'n',
    } as ChatMessageChunk);
    await tick();
    await view.run(() => routes.action(view));
    await view.send('u2');
    expect(secondReply(view)).toEqual(aloneInB);
    finishTool();
    await tick();
    expect(secondReply(view)).toEqual(aloneInB);
  });

  it.each(['resolves', 'rejects'] as const)(
    'sends while a reconnect of the cancelled reply is pending, and nothing changes when it %s',
    async (how) => {
      let settle!: { resolve: (stream: null) => void; reject: (error: Error) => void };
      const view = setup({
        adapter: {
          reconnectToStream: () =>
            new Promise((resolve, reject) => {
              settle = { resolve, reject };
            }),
        },
      });
      await view.send('u1');
      view.streams[0].close();
      await tick();
      await view.run(() => routes.action(view));
      await view.send('u2');
      expect(secondReply(view)).toEqual(aloneInB);
      if (how === 'resolves') {
        settle.resolve(null);
      } else {
        settle.reject(new Error('late'));
      }
      await tick();
      expect(secondReply(view)).toEqual(aloneInB);
    },
  );

  it('drops a chunk that was read before the switch', async () => {
    const view = setup();
    await view.send('u1');
    await view.run(() => {
      view.streams[0].enqueue({ type: 'text-delta', id: 't', delta: ' there' });
      routes.action(view);
      void view.chat.sendMessage({ id: 'u2', parts });
    });
    expect(secondReply(view)).toEqual(aloneInB);
  });

  it('sends from `onMessagesChange` when it switches as the reply is inserted', async () => {
    const view: View = setup({
      onMessagesChange: (messages) => {
        if (
          view.store.state.activeConversationId === 'A' &&
          messages.some(({ id }) => id === 'r1')
        ) {
          routes.action(view);
          void view.chat.sendMessage({ id: 'u2', parts });
        }
      },
    });
    const scopes = new Set<string | undefined>();
    view.store.subscribe((state) => {
      if (state.isStreaming && state.messageIds.includes('u2')) {
        scopes.add(state.streamingConversationId);
      }
    });
    await view.send('u1');
    expect(secondReply(view)).toEqual(aloneInB);
    expect([...scopes]).toEqual(['B']);
  });

  it('sends while `onFinish` of a stopped reply is pending, and still marks its message cancelled', async () => {
    const { settle, onFinish } = pendingFinish();
    const view = setup({ onFinish });
    await view.send('u1');
    await view.run(() => view.chat.stopStreaming());
    await view.send('u2');
    expect(view.sendMessage).toHaveBeenCalledTimes(2);
    settle[0]();
    await tick();
    expect(view.store.state.messagesById.u1.status).toBe('cancelled');
    expect(view.store.state.messagesById.u2.status).toBe('sending');
    expect(view.store.state.isStreaming).toBe(true);
  });

  it('keeps the status and the reply of a retry when the cancelled request settles later', async () => {
    const { settle, onFinish } = pendingFinish();
    const view = setup({ onFinish });
    await view.send('u1');
    await view.run(() => view.chat.stopStreaming());
    await view.run(() => void view.chat.retry('u1'));
    await view.finish(1);
    settle[0]();
    await tick();
    expect(view.store.state.messagesById.u1.status).toBe('sent');
    await view.run(() => void view.chat.retry('u1'));
    expect(view.store.state.messageIds).toEqual(['u1', 'r3']);
  });

  it('marks a retry sent when the cancelled request settles before it', async () => {
    const { settle, onFinish } = pendingFinish();
    const view = setup({ onFinish });
    await view.send('u1');
    await view.run(() => view.chat.stopStreaming());
    await view.run(() => void view.chat.retry('u1'));
    settle[0]();
    await tick();
    expect(view.store.state.messagesById.u1.status).toBe('sending');
    await view.finish(1);
    expect(view.store.state.messagesById.u1.status).toBe('sent');
  });

  it('keeps the status of a retry made after returning when the request left behind rejects', async () => {
    let reject: ((error: Error) => void) | undefined;
    const user: ChatMessage = { id: 'u1', conversationId: 'A', role: 'user', parts };
    const view: View = setup({
      adapter: {
        listMessages: async ({ conversationId }) => ({
          messages: conversationId === 'A' ? [user] : [],
        }),
        sendMessage: () =>
          reject
            ? Promise.resolve(view.reply())
            : new Promise((_, rej) => {
                reject = rej;
              }),
      },
    });
    await tick();
    await view.run(() => void view.chat.retry('u1'));
    await view.run(() => routes.action(view));
    await view.run(() => void view.chat.setActiveConversation('A'));
    await view.run(() => void view.chat.retry('u1'));
    await view.finish(0);
    reject?.(new Error('late'));
    await tick();
    expect(view.sendMessage).toHaveBeenCalledTimes(2);
    expect(view.store.state.messagesById.u1.status).toBe('sent');
  });

  it('regenerates again while `onFinish` of a stopped regeneration is pending', async () => {
    const { settle, onFinish } = pendingFinish();
    const view: View = setup({
      onFinish,
      initialMessages: [
        { id: 'u1', conversationId: 'A', role: 'user', parts },
        { id: 'r0', conversationId: 'A', role: 'assistant', parts },
      ],
      adapter: { regenerate: async () => view.reply() },
    });
    await view.run(() => void view.chat.regenerate('r0'));
    await view.run(() => view.chat.stopStreaming());
    await view.run(() => void view.chat.regenerate('r1'));
    await view.finish(1);
    settle[0]();
    await tick();
    await view.run(() => void view.chat.retry('u1'));
    expect(view.store.state.messageIds).toEqual(['u1', 'r3']);
  });

  it('ignores a late rejection of a regeneration that was left', async () => {
    let reject!: (error: Error) => void;
    const view = setup({
      initialMessages: [
        { id: 'u1', conversationId: 'A', role: 'user', parts },
        { id: 'r0', conversationId: 'A', role: 'assistant', parts },
      ],
      adapter: {
        regenerate: () =>
          new Promise((_, rej) => {
            reject = rej;
          }),
      },
    });
    await view.run(() => void view.chat.regenerate('r0'));
    await view.run(() => routes.action(view));
    await view.send('u2');
    expect(view.sendMessage).toHaveBeenCalledTimes(1);
    reject(new Error('late'));
    await tick();
    expect(view.store.state.isStreaming).toBe(true);
    expect(view.store.state.error).toBe(null);
  });

  it('sends from `onFinish` of a stopped reply', async () => {
    const view: View = setup({
      onFinish: ({ message }) => {
        if (message.id === 'r1') {
          void view.chat.sendMessage({ id: 'u2', parts });
        }
      },
    });
    await view.send('u1');
    await view.run(() => view.chat.stopStreaming());
    expect(view.store.state.messageIds).toEqual(['u1', 'r1', 'u2', 'r2']);
    expect(view.store.state.messagesById.u1.status).toBe('cancelled');
    expect(view.store.state.isStreaming).toBe(true);
  });

  it('makes no request from `onFinish` of a reply cancelled by unmounting (pin)', async () => {
    let finishCount = 0;
    const view: View = setup({
      onFinish: () => {
        finishCount += 1;
        void view.chat.sendMessage({ id: 'u2', parts });
      },
    });
    await view.send('u1');
    view.unmount();
    await tick();
    expect(finishCount).toBe(1);
    expect(view.sendMessage).toHaveBeenCalledTimes(1);
  });

  it('refuses a message sent by a store subscriber while another is being added (pin)', async () => {
    const view = setup();
    let isDone = false;
    view.store.subscribe(() => {
      if (!isDone) {
        isDone = true;
        void view.chat.sendMessage({ id: 'again', parts });
      }
    });
    await view.send('u1');
    expect(view.sendMessage).toHaveBeenCalledTimes(1);
    expect(view.store.state.messageIds).toEqual(['u1', 'r1']);
  });

  it.each(['stop', 'abort'] as const)(
    'refuses a message sent from the %s hook, before the switch is published (pin)',
    async (hook) => {
      const view: View = setup({
        adapter: {
          stop: () => {
            if (hook === 'stop') {
              void view.chat.sendMessage({ id: 'u2', parts });
            }
          },
        },
      });
      await view.send('u1');
      if (hook === 'abort') {
        view.sendMessage.mock.calls[0][0].signal.addEventListener('abort', () => {
          void view.chat.sendMessage({ id: 'u2', parts });
        });
      }
      await view.run(() => routes.action(view));
      expect(view.sendMessage).toHaveBeenCalledTimes(1);
      expect(view.store.state.messageIds).toEqual([]);
    },
  );

  it('with controlled messages, refuses a message sent before the parent renders the new thread (pin)', async () => {
    const { reply } = setup();
    const sendMessage = vi.fn<SendMessage>(async () => reply());
    function Parent({ children }: React.PropsWithChildren) {
      const [threads, setThreads] = React.useState<Record<string, ChatMessage[]>>({ A: [], B: [] });
      const [activeId, setActiveId] = React.useState('A');
      return (
        <ChatProvider
          adapter={{ sendMessage }}
          activeConversationId={activeId}
          onActiveConversationChange={(id) => setActiveId(id!)}
          messages={threads[activeId]}
          onMessagesChange={(messages) => setThreads((prev) => ({ ...prev, [activeId]: messages }))}
        >
          {children}
        </ChatProvider>
      );
    }
    const { result } = renderHook(() => useChat(), { wrapper: Parent });
    act(() => void result.current.sendMessage({ id: 'u1', parts }));
    await tick();
    await act(async () => {
      await result.current.setActiveConversation('B');
      void result.current.sendMessage({ id: 'u2', parts });
    });
    await tick();
    expect(sendMessage).toHaveBeenCalledTimes(1);
  });
});

describe('writes of a reply that was replaced', () => {
  const history: ChatMessage[] = [
    { id: 'u1', conversationId: 'A', role: 'user', parts },
    { id: 'r0', conversationId: 'A', role: 'assistant', parts },
  ];

  // Everything that differs from a clean run of u2 in B, also when a later write repairs it.
  function watchSecond(view: View) {
    const problems = new Set<string>();
    view.store.subscribe((state) => {
      const { messageIds, isStreaming, error, streamingConversationId, messageErrorsById } = state;
      if (!messageIds.includes('u2') || view.sendMessage.mock.calls.length < 2) {
        return;
      }
      if (!isStreaming || streamingConversationId !== 'B') {
        problems.add('streaming');
      }
      if (error || Object.keys(messageErrorsById).length > 0) {
        problems.add('error');
      }
      if (messageIds[0] !== 'u2' || messageIds.length > 2) {
        problems.add('messages');
      }
    });
    return problems;
  }

  // Leaves A and sends in B, once, as soon as the store matches.
  function leaveWhen(view: View, matches: (state: View['store']['state']) => boolean) {
    let isDone = false;
    view.store.subscribe((state) => {
      if (!isDone && matches(state)) {
        isDone = true;
        routes.action(view);
        void view.chat.sendMessage({ id: 'u2', parts });
      }
    });
  }

  it.each<[string, string, (view: View) => void]>([
    ['finishes', 'sent', (view) => view.streams[0].enqueue({ type: 'finish', messageId: 'r1' })],
    ['aborts', 'cancelled', (view) => view.streams[0].enqueue({ type: 'abort', messageId: 'r1' })],
    ['disconnects', 'error', (view) => view.streams[0].close()],
    ['fails', 'error', (view) => view.streams[0].error(new Error('broken'))],
    ['is stopped', 'cancelled', (view) => view.chat.stopStreaming()],
  ])('stops writing when it is replaced as it %s', async (_, status, end) => {
    const view = setup();
    await view.send('u1');
    const problems = watchSecond(view);
    leaveWhen(view, ({ messagesById }) => messagesById.r1?.status === status);
    await view.run(() => end(view));
    expect(secondReply(view)).toEqual(aloneInB);
    expect([...problems]).toEqual([]);
  });

  it('keeps the error of a dropped stream out of a message sent after stopping it', async () => {
    const view = setup();
    await view.send('u1');
    const errors: unknown[] = [];
    let isDone = false;
    view.store.subscribe(({ isStreaming, error }) => {
      if (isDone) {
        errors.push(error);
      } else if (!isStreaming) {
        isDone = true;
        view.chat.stopStreaming();
        void view.chat.sendMessage({ id: 'u2', parts });
      }
    });
    await view.run(() => view.streams[0].close());
    expect(view.sendMessage).toHaveBeenCalledTimes(2);
    expect(view.store.state.isStreaming).toBe(true);
    expect(errors.filter(Boolean)).toEqual([]);
  });

  it('does not re-add a reply replaced as its first text part is inserted', async () => {
    const view = setup();
    const problems = watchSecond(view);
    leaveWhen(view, ({ messagesById }) => messagesById.r1?.parts.length === 1);
    await view.send('u1');
    expect(secondReply(view)).toEqual(aloneInB);
    expect([...problems]).toEqual([]);
  });

  it.each(['the message error', '`onError`'] as const)(
    'stops writing when a failed request is replaced from %s',
    async (from) => {
      let errorCount = 0;
      const view: View = setup({
        onError: () => {
          errorCount += 1;
          if (from === '`onError`') {
            routes.action(view);
            void view.chat.sendMessage({ id: 'u2', parts });
          }
        },
        adapter: {
          sendMessage: async ({ conversationId }) => {
            if (conversationId === 'A') {
              throw new Error('no');
            }
            return view.reply();
          },
        },
      });
      const problems = watchSecond(view);
      if (from === 'the message error') {
        leaveWhen(view, ({ messageErrorsById }) => messageErrorsById.u1 != null);
      }
      await view.send('u1');
      expect(secondReply(view)).toEqual(aloneInB);
      expect([...problems]).toEqual([]);
      expect(errorCount).toBe(1);
    },
  );

  it('stops writing when a failed regeneration is replaced as its reply is restored', async () => {
    const onError = vi.fn();
    const view = setup({
      onError,
      initialMessages: [
        { id: 'u1', conversationId: 'A', role: 'user', parts },
        { id: 'r0', conversationId: 'A', role: 'assistant', parts },
      ],
      adapter: { regenerate: async () => Promise.reject(new Error('no')) },
    });
    const errors: unknown[] = [];
    const streaming: boolean[] = [];
    view.store.subscribe(({ messageIds, error, isStreaming }) => {
      if (messageIds.includes('u2') && view.sendMessage.mock.calls.length > 0) {
        errors.push(error);
        streaming.push(isStreaming);
      }
    });
    let wasRemoved = false;
    leaveWhen(view, ({ messagesById }) => {
      wasRemoved ||= !messagesById.r0;
      return wasRemoved && messagesById.r0 != null;
    });
    await view.run(() => void view.chat.regenerate('r0'));
    expect(view.sendMessage).toHaveBeenCalledTimes(1);
    expect(view.store.state.messageIds).toEqual(['u2', 'r1']);
    expect(new Set(streaming)).toEqual(new Set([true]));
    expect(new Set(errors)).toEqual(new Set([null]));
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it('keeps the regenerated reply linked when the stopped request settles later', async () => {
    const { settle, onFinish } = pendingFinish();
    const view: View = setup({ onFinish, adapter: { regenerate: async () => view.reply() } });
    await view.send('u1');
    await view.run(() => view.chat.stopStreaming());
    await view.run(() => void view.chat.regenerate('r1'));
    await view.finish(1);
    settle[0]();
    await tick();
    expect(view.store.state.messagesById.u1.status).toBe('cancelled');
    await view.run(() => void view.chat.retry('u1'));
    expect(view.store.state.messageIds).toEqual(['u1', 'r3']);
  });

  it('leaves a reply alone that reuses the id of the replaced one', async () => {
    let finishTool!: () => void;
    const view = setup({
      onToolCall: () =>
        new Promise<void>((resolve) => {
          finishTool = resolve;
        }),
      adapter: {
        sendMessage: async ({ conversationId }) =>
          new ReadableStream({
            start(controller) {
              controller.enqueue({ type: 'start', messageId: 'same' });
              if (conversationId === 'A') {
                controller.enqueue({
                  type: 'tool-input-start',
                  toolCallId: 'c',
                  toolName: 'n',
                  dynamic: true,
                });
              }
            },
          }),
      },
    });
    await view.send('u1');
    await view.run(() => routes.action(view));
    await view.send('u2');
    finishTool();
    await tick();
    expect(view.store.state.messageIds).toEqual(['u2', 'same']);
    expect(view.store.state.messagesById.same.status).toBe('streaming');
  });

  it.each(['sendMessage', 'regenerate'] as const)(
    'does not report the error of the next request as its own (%s)',
    async (action) => {
      let settle!: () => void;
      const onError = vi.fn();
      const view: View = setup({
        onError,
        onFinish: (() =>
          new Promise<void>((resolve) => {
            settle = resolve;
          })) as ChatProviderProps['onFinish'],
        adapter: {
          regenerate: async () => view.reply(),
          sendMessage: async ({ message }) => {
            if (message.id === 'u2') {
              throw new Error('second');
            }
            return view.reply();
          },
        },
        initialMessages: action === 'regenerate' ? history : [],
      });
      await view.run(() => {
        void (action === 'regenerate'
          ? view.chat.regenerate('r0')
          : view.chat.sendMessage({ id: 'u1', parts }));
      });
      await view.run(() => view.streams[0].close());
      await view.run(() => view.chat.stopStreaming());
      await view.send('u2');
      expect(onError).toHaveBeenCalledTimes(1);
      settle();
      await tick();
      expect(onError).toHaveBeenCalledTimes(1);
      expect(view.store.state.error?.message).toBe('second');
    },
  );

  it('ignores an empty stream that the adapter returns late', async () => {
    let resolve!: (stream: ReadableStream) => void;
    const view: View = setup({
      adapter: {
        sendMessage: ({ conversationId }) =>
          conversationId === 'A'
            ? new Promise((res) => {
                resolve = res;
              })
            : Promise.resolve(view.reply()),
      },
    });
    await view.send('u1');
    await view.run(() => routes.action(view));
    await view.send('u2');
    resolve(new ReadableStream({ start: (controller) => controller.close() }));
    await tick();
    expect(secondReply(view)).toEqual(aloneInB);
  });
});

describe('refusals while a cancelled reply settles', () => {
  // The reply has ended, so `isStreaming` is already false when the hook runs.
  it.each(['stop', 'abort'] as const)(
    'refuses a message sent from the %s hook while `onFinish` is pending (pin)',
    async (hook) => {
      let isArmed = false;
      const sendFrom = (from: string, view: View) => {
        if (isArmed && hook === from) {
          void view.chat.sendMessage({ id: 'again', parts });
        }
      };
      const view: View = setup({
        onFinish: (() => new Promise(() => {})) as ChatProviderProps['onFinish'],
        adapter: { stop: () => sendFrom('stop', view) },
      });
      await view.send('u1');
      view.sendMessage.mock.calls[0][0].signal.addEventListener('abort', () =>
        sendFrom('abort', view),
      );
      await view.finish(0);
      isArmed = true;
      await view.run(() => view.chat.stopStreaming());
      // The reply is already stopped here, and switching calls `stop()` again.
      await view.run(() => routes.action(view));
      expect(view.sendMessage).toHaveBeenCalledTimes(1);
      expect(view.store.state.messageIds).toEqual([]);
    },
  );

  it('sends after `stop()` threw', async () => {
    const stop = vi.fn().mockImplementationOnce(() => {
      throw new Error('stop');
    });
    const view = setup({
      onFinish: (() => new Promise(() => {})) as ChatProviderProps['onFinish'],
      adapter: { stop },
    });
    await view.send('u1');
    expect(() => act(() => view.chat.stopStreaming())).toThrow('stop');
    await tick();
    await view.send('u2');
    expect(view.sendMessage).toHaveBeenCalledTimes(2);
  });

  it.each([
    // The two `stop` cases are pins.
    ['stop', 1, false],
    ['stop', 1, true],
    ['onFinish', 2, false],
    ['onFinish', 2, true],
  ] as const)(
    'when `start` names another conversation, a message sent from %s makes %d request(s) (reconnect: %s)',
    async (from, requests, canReconnect) => {
      let controller!: ReadableStreamDefaultController<ChatMessageChunk>;
      let isArmed = false;
      const sendFrom = (hook: string, { chat }: View) => {
        if (isArmed && hook === from) {
          isArmed = false;
          void chat.sendMessage({ id: 'u2', parts });
        }
      };
      const view: View = setup({
        initialActiveConversationId: undefined,
        onFinish: () => sendFrom('onFinish', view),
        adapter: {
          stop: () => sendFrom('stop', view),
          ...(canReconnect && { reconnectToStream: async () => null }),
          sendMessage: async ({ message }) =>
            message.id === 'u2'
              ? view.reply()
              : new ReadableStream({
                  start: (value) => {
                    controller = value;
                  },
                }),
        },
      });
      await view.send('u1');
      await view.run(() => {
        view.emit({ type: 'conversation-added', conversation: { id: 'B' } });
        routes.action(view);
      });
      expect(view.store.state.isStreaming).toBe(true);
      isArmed = true;
      expect(() =>
        controller.enqueue({ type: 'start', messageId: 'r', conversationId: 'other' }),
      ).not.toThrow();
      await expect(tick).toWarnDev('MUI X Chat: The stream reported conversation "other"');
      expect(view.sendMessage).toHaveBeenCalledTimes(requests);
      expect(view.store.state.isStreaming).toBe(requests === 2);
      expect(view.store.state.messagesById.u1.status).toBe('cancelled');
    },
  );

  it('refuses a message after a stop that aborted nothing (pin)', async () => {
    const view = setup();
    await view.send('u1');
    // Drops the controller without aborting, so the stream still runs.
    act(() => view.store.resetMessages());
    await view.run(() => view.chat.stopStreaming());
    await view.send('u2');
    expect(view.sendMessage).toHaveBeenCalledTimes(1);
  });

  it('refuses a message sent from an abort listener while unmounting (pin)', async () => {
    const view = setup({
      onFinish: (() => new Promise(() => {})) as ChatProviderProps['onFinish'],
    });
    await view.send('u1');
    const { chat } = view;
    view.sendMessage.mock.calls[0][0].signal.addEventListener(
      'abort',
      () => void chat.sendMessage({ id: 'u2', parts }),
    );
    await view.finish(0);
    view.unmount();
    await tick();
    expect(view.sendMessage).toHaveBeenCalledTimes(1);
  });

  it('refuses other targets and a loading conversation without writing (pin)', async () => {
    const view = setup({ adapter: { listMessages: () => new Promise(() => {}) } });
    act(() => view.store.setHistoryStatus('loaded'));
    await view.send('u1');
    await view.run(() => routes.action(view));
    expect(view.store.state.historyStatus).toBe('loading');
    const stateBefore = view.store.state;
    await expect(() =>
      act(async () => view.chat.sendMessage({ id: 'u2', parts, conversationId: 'A' })),
    ).toWarnDev('`sendMessage()` was ignored because it targets conversation "A"');
    await expect(() => act(async () => view.chat.sendMessage({ id: 'u2', parts }))).toWarnDev(
      '`sendMessage()` was ignored because the message history of conversation "B"',
    );
    expect(view.store.state).toBe(stateBefore);
    expect(view.sendMessage).toHaveBeenCalledTimes(1);
  });

  it.each(['sendMessage', 'regenerate'] as const)(
    'accepts a message a store subscriber sends on the last write of a finished reply (%s, pin)',
    async (action) => {
      const view: View = setup({ adapter: { regenerate: async () => view.reply() } });
      await view.send('u1');
      await view.finish(0);
      if (action === 'regenerate') {
        await view.run(() => void view.chat.regenerate('r1'));
      } else {
        await view.send('u2');
      }
      const requests = view.sendMessage.mock.calls.length;
      let isQueued = true;
      view.store.subscribe((state) => {
        if (isQueued && !state.isStreaming && state.activeStreamAbortController === null) {
          isQueued = false;
          void view.chat.sendMessage({ id: 'queued', parts });
        }
      });
      await view.finish(1);
      expect(isQueued).toBe(false);
      expect(view.sendMessage).toHaveBeenCalledTimes(requests + 1);
    },
  );

  it('accepts a message after a store subscriber threw on the last write of a reply (pin)', async () => {
    const view = setup();
    let sent!: Promise<unknown>;
    await view.run(() => {
      sent = view.chat.sendMessage({ id: 'u1', parts }).catch((error: unknown) => error);
    });
    let shouldThrow = true;
    view.store.subscribe((state) => {
      if (shouldThrow && !state.isStreaming && state.activeStreamAbortController === null) {
        shouldThrow = false;
        throw new Error('subscriber');
      }
    });
    await view.finish(0);
    await act(async () => {
      await sent;
    });
    expect(shouldThrow).toBe(false);
    await view.send('u2');
    expect(view.sendMessage).toHaveBeenCalledTimes(2);
  });

  it('makes no request from `onFinish` when a child stops the stream as the chat unmounts (pin)', async () => {
    const sendMessage = vi.fn<SendMessage>(
      async () =>
        new ReadableStream<ChatMessageChunk>({
          start(controller) {
            controller.enqueue({ type: 'start', messageId: 'r1' });
          },
        }),
    );
    let chat!: ReturnType<typeof useChat>;
    const view = renderHook(
      () => {
        chat = useChat();
        const { stopStreaming } = chat;
        React.useEffect(() => () => stopStreaming(), [stopStreaming]);
      },
      {
        wrapper: ({ children }: React.PropsWithChildren) => (
          <ChatProvider
            adapter={{ sendMessage }}
            initialActiveConversationId="A"
            onFinish={() => void chat.sendMessage({ id: 'u2', parts })}
          >
            {children}
          </ChatProvider>
        ),
      },
    );
    act(() => void chat.sendMessage({ id: 'u1', parts }));
    await tick();
    view.unmount();
    await tick();
    expect(sendMessage).toHaveBeenCalledTimes(1);
  });

  it('refuses a message sent from an abort listener that also switches (pin)', async () => {
    const view = setup();
    await view.send('u1');
    const { chat } = view;
    view.sendMessage.mock.calls[0][0].signal.addEventListener('abort', () => {
      void chat.setActiveConversation('B');
      void chat.sendMessage({ id: 'u2', parts });
    });
    await view.run(() => view.chat.stopStreaming());
    expect(view.sendMessage).toHaveBeenCalledTimes(1);
  });

  it('makes no request from `onFinish` of a replaced reply once the chat unmounted (pin)', async () => {
    let resume = () => {};
    const view: View = setup({
      onFinish: (async ({ message }: ChatOnFinishPayload) => {
        if (message.id === 'r1') {
          await new Promise<void>((resolve) => {
            resume = resolve;
          });
          void view.chat.sendMessage({ id: 'u3', parts });
        }
      }) as ChatProviderProps['onFinish'],
    });
    await view.send('u1');
    await view.run(() => view.chat.stopStreaming());
    await view.send('u2');
    expect(view.sendMessage).toHaveBeenCalledTimes(2);
    view.unmount();
    await tick();
    resume();
    await tick();
    expect(view.sendMessage).toHaveBeenCalledTimes(2);
  });

  it.skipIf(!('Activity' in React))(
    'sends after the chat was hidden and revealed while the request left behind never settles',
    async () => {
      let setHidden: (hidden: boolean) => void = () => {};
      const sendMessage = vi.fn<SendMessage>(() => new Promise(() => {}));
      function Wrapper({ children }: React.PropsWithChildren) {
        const [hidden, setHiddenState] = React.useState(false);
        setHidden = setHiddenState;
        return (
          <React.Activity mode={hidden ? 'hidden' : 'visible'}>
            <ChatProvider adapter={{ sendMessage }} initialActiveConversationId="A">
              {children}
            </ChatProvider>
          </React.Activity>
        );
      }
      const { result } = renderHook(() => useChat(), { wrapper: Wrapper });
      act(() => void result.current.sendMessage({ id: 'u1', parts }));
      await tick();
      act(() => setHidden(true));
      act(() => setHidden(false));
      await act(() => result.current.setActiveConversation('B'));
      act(() => void result.current.sendMessage({ id: 'u2', parts }));
      await tick();
      expect(sendMessage).toHaveBeenCalledTimes(2);
    },
  );

  it('makes no request from `onFinish` when the chat unmounts right after a stop (pin)', async () => {
    const view: View = setup({
      onFinish: () => void view.chat.sendMessage({ id: 'u2', parts }),
    });
    await view.send('u1');
    act(() => view.chat.stopStreaming());
    view.unmount();
    await tick();
    expect(view.sendMessage).toHaveBeenCalledTimes(1);
  });
});
