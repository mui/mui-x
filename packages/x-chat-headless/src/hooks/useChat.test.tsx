import * as React from 'react';
import { act, renderHook, waitFor } from '@mui/internal-test-utils';
import { describe, expect, it, vi } from 'vitest';
import type { ChatAdapter, ChatSubscribeInput } from '../adapters';
import { createEchoAdapter } from '../adapters/createEchoAdapter';
import { ChatProvider } from '../ChatProvider';
import type { ChatProviderProps } from '../ChatProvider';
import type { ChatConversation, ChatMessage } from '../types/chat-entities';
import type { ChatToolMessagePart } from '../types/chat-message-parts';
import type { ChatRealtimeEvent } from '../types/chat-realtime';
import { useChat } from './useChat';
import { useChatStatus } from './useChatStatus';
import { useChatStore } from './useChatStore';

function createStream(values: any[] = []): ReadableStream<any> {
  return new ReadableStream({
    start(controller) {
      values.forEach((value) => controller.enqueue(value));
      controller.close();
    },
  });
}

function createPendingStream() {
  return new ReadableStream({
    start() {},
    cancel() {},
  });
}

function createControlledStream() {
  let controllerRef: ReadableStreamDefaultController<any> | null = null;
  let resolveReady: ((controller: ReadableStreamDefaultController<any>) => void) | null = null;
  const ready = new Promise<ReadableStreamDefaultController<any>>((resolve) => {
    resolveReady = resolve;
  });
  const cancel = vi.fn();

  return {
    stream: new ReadableStream({
      start(controller) {
        controllerRef = controller;
        resolveReady?.(controller);
      },
      cancel,
    }),
    cancel,
    async enqueue(value: any) {
      (controllerRef ?? (await ready)).enqueue(value);
    },
    async close() {
      (controllerRef ?? (await ready)).close();
    },
    async error(reason: unknown) {
      (controllerRef ?? (await ready)).error(reason);
    },
  };
}

function createAdapter(overrides: Partial<ChatAdapter> = {}): ChatAdapter {
  return {
    async sendMessage() {
      return createStream();
    },
    ...overrides,
  };
}

function createProviderWrapper(initialProps: Omit<ChatProviderProps, 'children'>) {
  let currentProps = initialProps;

  function Wrapper({ children }: React.PropsWithChildren) {
    return <ChatProvider {...currentProps}>{children}</ChatProvider>;
  }

  return {
    Wrapper,
    setProps(nextProps: Omit<ChatProviderProps, 'children'>) {
      currentProps = nextProps;
    },
  };
}

describe('useChat', () => {
  it('sends a user message optimistically, streams the assistant response, and keeps action references stable', async () => {
    const adapter = createAdapter({
      sendMessage: vi.fn(async ({ conversationId, message, messages }) => {
        expect(conversationId).toBe('c1');
        expect(message.role).toBe('user');
        expect(message.status).toBe('sending');
        expect(messages).toHaveLength(1);
        expect(messages[0].id).toBe(message.id);

        return createStream([
          { type: 'start', messageId: 'assistant-1' },
          { type: 'text-delta', id: 'text-1', delta: 'Hello back' },
          { type: 'finish', messageId: 'assistant-1', finishReason: 'stop' },
        ]);
      }),
    });
    const { Wrapper } = createProviderWrapper({
      adapter,
    });
    const { result } = renderHook(() => useChat(), { wrapper: Wrapper });

    const initialSendMessage = result.current.sendMessage;
    const initialStopStreaming = result.current.stopStreaming;

    await act(async () => {
      await result.current.sendMessage({
        conversationId: 'c1',
        parts: [{ type: 'text', text: 'Hello' }],
      });
    });

    expect(result.current.sendMessage).toBe(initialSendMessage);
    expect(result.current.stopStreaming).toBe(initialStopStreaming);
    expect(adapter.sendMessage).toHaveBeenCalledTimes(1);
    expect(result.current.error).toBeNull();
    expect(result.current.isStreaming).toBe(false);
    expect(result.current.messages).toEqual([
      expect.objectContaining({
        conversationId: 'c1',
        role: 'user',
        status: 'sent',
        parts: [{ type: 'text', text: 'Hello' }],
      }),
      {
        id: 'assistant-1',
        conversationId: 'c1',
        role: 'assistant',
        status: 'sent',
        parts: [{ type: 'text', text: 'Hello back', state: 'done' }],
        createdAt: expect.any(String),
      },
    ]);
  });

  it('prevents double submit while streaming and stopStreaming cancels the active stream', async () => {
    const adapter = createAdapter({
      sendMessage: vi.fn(async () => createPendingStream()),
      stop: vi.fn(),
    });
    const { Wrapper } = createProviderWrapper({
      adapter,
    });
    const { result } = renderHook(() => useChat(), { wrapper: Wrapper });

    act(() => {
      void result.current.sendMessage({
        conversationId: 'c1',
        parts: [{ type: 'text', text: 'First' }],
      });
    });

    await waitFor(() => {
      expect(result.current.isStreaming).toBe(true);
    });

    await act(async () => {
      await result.current.sendMessage({
        conversationId: 'c1',
        parts: [{ type: 'text', text: 'Second' }],
      });
    });

    expect(adapter.sendMessage).toHaveBeenCalledTimes(1);

    act(() => {
      result.current.stopStreaming();
    });

    await waitFor(() => {
      expect(result.current.isStreaming).toBe(false);
    });

    expect(adapter.stop).toHaveBeenCalledTimes(1);
    expect(result.current.messages[0]?.status).toBe('cancelled');
  });

  it('stores the active stream abort controller on state and clears it after stopStreaming', async () => {
    const adapter = createAdapter({
      sendMessage: vi.fn(async () => createPendingStream()),
      stop: vi.fn(),
    });
    const { Wrapper } = createProviderWrapper({
      adapter,
    });
    const { result } = renderHook(
      () => ({
        chat: useChat(),
        store: useChatStore(),
      }),
      { wrapper: Wrapper },
    );

    act(() => {
      void result.current.chat.sendMessage({
        conversationId: 'c1',
        parts: [{ type: 'text', text: 'First' }],
      });
    });

    await waitFor(() => {
      expect(result.current.store.state.activeStreamAbortController).toBeInstanceOf(
        AbortController,
      );
    });

    act(() => {
      result.current.chat.stopStreaming();
    });

    await waitFor(() => {
      expect(result.current.store.state.activeStreamAbortController).toBeNull();
    });

    expect(adapter.stop).toHaveBeenCalledTimes(1);
  });

  it('aborts an active stream during unmount and clears the pending controller', async () => {
    const controlledStream = createControlledStream();
    const stop = vi.fn();
    let signalRef: AbortSignal | undefined;
    const adapter = createAdapter({
      sendMessage: vi.fn(async ({ signal }) => {
        signalRef = signal;
        return controlledStream.stream;
      }),
      stop,
    });
    const { Wrapper } = createProviderWrapper({
      adapter,
    });
    const { result, unmount } = renderHook(
      () => ({
        chat: useChat(),
        store: useChatStore(),
      }),
      { wrapper: Wrapper },
    );

    let sendPromise!: Promise<void>;

    act(() => {
      sendPromise = result.current.chat.sendMessage({
        conversationId: 'c1',
        parts: [{ type: 'text', text: 'Stream on unmount' }],
      });
    });

    await waitFor(() => {
      expect(result.current.chat.isStreaming).toBe(true);
      expect(result.current.store.state.activeStreamAbortController).toBeInstanceOf(
        AbortController,
      );
    });

    const store = result.current.store;
    const userMessageId = result.current.chat.messages[0]?.id;

    unmount();

    await sendPromise;

    expect(signalRef?.aborted).toBe(true);
    expect(stop).toHaveBeenCalledTimes(1);
    expect(controlledStream.cancel).toHaveBeenCalledTimes(1);
    expect(store.state.activeStreamAbortController).toBeNull();
    expect(store.state.isStreaming).toBe(false);
    expect(store.state.messageIds).toEqual([userMessageId]);
    expect(store.state.messagesById[userMessageId ?? '']).toEqual(
      expect.objectContaining({
        id: userMessageId,
        status: 'cancelled',
      }),
    );
  });

  describe('adapter.stop', () => {
    it.each(['stopStreaming()', 'a conversation switch', 'an unmount'])(
      'is not called by %s while idle',
      async (action) => {
        const stop = vi.fn();
        const { Wrapper } = createProviderWrapper({
          adapter: createAdapter({ stop }),
          initialActiveConversationId: 'c1',
        });
        const { result, unmount } = renderHook(() => ({ chat: useChat(), store: useChatStore() }), {
          wrapper: Wrapper,
        });

        if (action === 'stopStreaming()') {
          act(() => {
            result.current.chat.stopStreaming();
          });
        } else if (action === 'a conversation switch') {
          await act(async () => {
            await result.current.chat.setActiveConversation('c2');
          });
        } else {
          unmount();
        }

        expect(stop).not.toHaveBeenCalled();
      },
    );

    it('is called once when the response is stopped twice and the chat then unmounts', async () => {
      const stop = vi.fn();
      const sendMessage = vi.fn(() => new Promise<never>(() => {}));
      const { Wrapper } = createProviderWrapper({
        adapter: createAdapter({ sendMessage, stop }),
        initialActiveConversationId: 'c1',
      });
      const { result, unmount } = renderHook(() => ({ chat: useChat(), store: useChatStore() }), {
        wrapper: Wrapper,
      });

      act(() => {
        void result.current.chat.sendMessage({ parts: [{ type: 'text', text: 'Hello' }] });
      });
      await waitFor(() => {
        expect(sendMessage).toHaveBeenCalledTimes(1);
      });

      act(() => {
        result.current.chat.stopStreaming();
        result.current.chat.stopStreaming();
      });
      unmount();

      expect(stop).toHaveBeenCalledTimes(1);
    });

    it('is called once when a reply waiting to reconnect is stopped twice', async () => {
      const stop = vi.fn();
      const reconnectToStream = vi.fn<NonNullable<ChatAdapter['reconnectToStream']>>(
        () => new Promise<never>(() => {}),
      );
      const { Wrapper } = createProviderWrapper({
        adapter: createAdapter({
          sendMessage: vi.fn(async () => createStream([{ type: 'start', messageId: 'a1' }])),
          reconnectToStream,
          stop,
        }),
        initialActiveConversationId: 'c1',
      });
      const { result } = renderHook(() => ({ chat: useChat(), store: useChatStore() }), {
        wrapper: Wrapper,
      });

      act(() => {
        void result.current.chat.sendMessage({ parts: [{ type: 'text', text: 'Hello' }] });
      });
      await waitFor(() => {
        expect(reconnectToStream).toHaveBeenCalledTimes(1);
      });

      act(() => {
        result.current.chat.stopStreaming();
        result.current.chat.stopStreaming();
      });

      expect(stop).toHaveBeenCalledTimes(1);
      expect(reconnectToStream.mock.calls[0][0].signal.aborted).toBe(true);
    });

    it('is not called after the reply finished while onFinish is pending', async () => {
      const stop = vi.fn();
      const sendMessage = vi.fn<ChatAdapter['sendMessage']>(async () =>
        createStream([
          { type: 'start', messageId: 'a1' },
          { type: 'finish', messageId: 'a1' },
        ]),
      );
      const onFinish = vi.fn(() => new Promise<never>(() => {}));
      const { Wrapper } = createProviderWrapper({
        adapter: createAdapter({ sendMessage, stop }),
        initialActiveConversationId: 'c1',
        onFinish,
      });
      const { result, unmount } = renderHook(() => ({ chat: useChat(), store: useChatStore() }), {
        wrapper: Wrapper,
      });

      act(() => {
        void result.current.chat.sendMessage({ parts: [{ type: 'text', text: 'Hello' }] });
      });
      await waitFor(() => {
        expect(onFinish).toHaveBeenCalledTimes(1);
      });

      act(() => {
        result.current.chat.stopStreaming();
      });
      unmount();

      expect(stop).not.toHaveBeenCalled();
    });

    it('is called once when the streaming conversation is removed and the chat then unmounts', async () => {
      const stop = vi.fn();
      let onEvent: (event: ChatRealtimeEvent) => void = () => {};
      const { Wrapper } = createProviderWrapper({
        adapter: createAdapter({
          sendMessage: vi.fn(async () => createPendingStream()),
          subscribe: ({ onEvent: handler }) => {
            onEvent = handler;
            return () => {};
          },
          stop,
        }),
        initialActiveConversationId: 'c1',
        initialConversations: [{ id: 'c1' }],
      });
      const { result, unmount } = renderHook(() => ({ chat: useChat(), store: useChatStore() }), {
        wrapper: Wrapper,
      });

      act(() => {
        void result.current.chat.sendMessage({ parts: [{ type: 'text', text: 'Hello' }] });
      });
      await waitFor(() => {
        expect(result.current.chat.isStreaming).toBe(true);
      });

      act(() => {
        onEvent({ type: 'conversation-removed', conversationId: 'c1' });
      });
      expect(stop).toHaveBeenCalledTimes(1);

      unmount();

      expect(stop).toHaveBeenCalledTimes(1);
    });

    it('leaves the request cancelled when it throws', async () => {
      const stop = vi.fn((): void => {
        throw new Error('Cancel failed');
      });
      const sendMessage = vi.fn<ChatAdapter['sendMessage']>(async () => createPendingStream());
      const { Wrapper } = createProviderWrapper({
        adapter: createAdapter({ sendMessage, stop }),
        initialActiveConversationId: 'c1',
      });
      const { result } = renderHook(() => ({ chat: useChat(), store: useChatStore() }), {
        wrapper: Wrapper,
      });

      let sendPromise!: Promise<void>;
      act(() => {
        sendPromise = result.current.chat.sendMessage({ parts: [{ type: 'text', text: 'Hello' }] });
      });
      await waitFor(() => {
        expect(sendMessage).toHaveBeenCalledTimes(1);
      });

      await act(async () => {
        try {
          expect(() => result.current.chat.stopStreaming()).toThrow('Cancel failed');
          expect(sendMessage.mock.calls[0][0].signal.aborted).toBe(true);
          expect(result.current.store.state.activeStreamAbortController).toBeNull();
          expect(() => result.current.chat.stopStreaming()).not.toThrow();
        } finally {
          stop.mockImplementation(() => {});
          await sendPromise;
        }
      });
    });

    it('is not called when a subscriber stops the reply as it finishes', async () => {
      const stop = vi.fn();
      const sendMessage = vi.fn<ChatAdapter['sendMessage']>(async () =>
        createStream([
          { type: 'start', messageId: 'a1' },
          { type: 'finish', messageId: 'a1' },
        ]),
      );
      const { Wrapper } = createProviderWrapper({
        adapter: createAdapter({ sendMessage, stop }),
        initialActiveConversationId: 'c1',
      });
      const { result } = renderHook(() => ({ chat: useChat(), store: useChatStore() }), {
        wrapper: Wrapper,
      });
      const { chat, store } = result.current;
      const unsubscribe = store.registerStoreEffect(
        (state) => state.isStreaming,
        (_, isStreaming) => {
          if (!isStreaming) {
            unsubscribe();
            chat.stopStreaming();
          }
        },
      );

      let sendPromise!: Promise<void>;
      act(() => {
        sendPromise = chat.sendMessage({ parts: [{ type: 'text', text: 'Hello' }] });
      });
      await act(async () => {
        await sendPromise;
      });

      expect(stop).not.toHaveBeenCalled();
    });

    it('is not called for a controller set on the store, which is still aborted', () => {
      const stop = vi.fn();
      const { Wrapper } = createProviderWrapper({
        adapter: createAdapter({ stop }),
        initialActiveConversationId: 'c1',
      });
      const { result } = renderHook(() => ({ chat: useChat(), store: useChatStore() }), {
        wrapper: Wrapper,
      });
      const controller = new AbortController();

      act(() => {
        result.current.store.setActiveStreamAbortController(controller);
      });
      act(() => {
        result.current.chat.stopStreaming();
      });

      expect(controller.signal.aborted).toBe(true);
      expect(result.current.store.state.activeStreamAbortController).toBeNull();
      expect(stop).not.toHaveBeenCalled();
    });

    it('still aborts a finished reply on a switch, so a late onFinish failure stays out of the next conversation', async () => {
      const stop = vi.fn();
      let rejectFinish!: (error: Error) => void;
      const onFinish = vi.fn(
        () =>
          new Promise<void>((_, reject) => {
            rejectFinish = reject;
          }),
      );
      const sendMessage = vi.fn<ChatAdapter['sendMessage']>(async () =>
        createStream([
          { type: 'start', messageId: 'a1' },
          { type: 'finish', messageId: 'a1' },
        ]),
      );
      const { Wrapper } = createProviderWrapper({
        adapter: createAdapter({ sendMessage, stop }),
        initialActiveConversationId: 'c1',
        onFinish,
      });
      const { result } = renderHook(() => ({ chat: useChat(), store: useChatStore() }), {
        wrapper: Wrapper,
      });

      act(() => {
        void result.current.chat.sendMessage({ parts: [{ type: 'text', text: 'Hello' }] });
      });
      await waitFor(() => {
        expect(onFinish).toHaveBeenCalledTimes(1);
      });
      await act(async () => {
        await result.current.chat.setActiveConversation('c2');
      });
      await act(async () => {
        rejectFinish(new Error('save failed'));
      });

      expect(sendMessage.mock.calls[0][0].signal.aborted).toBe(true);
      expect(result.current.store.state.activeConversationId).toBe('c2');
      expect(result.current.store.state.error).toBeNull();
      expect(stop).not.toHaveBeenCalled();
    });
  });

  it('assembles streamed assistant parts end-to-end from envelopes and batched deltas', async () => {
    const adapter = createAdapter({
      sendMessage: vi.fn(async () =>
        createStream([
          {
            eventId: 'evt-1',
            sequence: 1,
            chunk: { type: 'start', messageId: 'assistant-1' },
          },
          {
            eventId: 'evt-2',
            sequence: 2,
            chunk: { type: 'reasoning-delta', id: 'reasoning-1', delta: 'Thinking' },
          },
          {
            eventId: 'evt-4',
            sequence: 4,
            chunk: { type: 'text-delta', id: 'text-1', delta: ' world' },
          },
          {
            eventId: 'evt-3',
            sequence: 3,
            chunk: { type: 'text-delta', id: 'text-1', delta: 'Hello' },
          },
          {
            eventId: 'evt-4',
            sequence: 4,
            chunk: { type: 'text-delta', id: 'text-1', delta: ' world' },
          },
          {
            eventId: 'evt-5',
            sequence: 5,
            chunk: { type: 'text-end', id: 'text-1' },
          },
          {
            eventId: 'evt-6',
            sequence: 6,
            chunk: { type: 'tool-input-start', toolCallId: 'tool-1', toolName: 'search' },
          },
          {
            eventId: 'evt-7',
            sequence: 7,
            chunk: {
              type: 'tool-input-available',
              toolCallId: 'tool-1',
              toolName: 'search',
              input: { query: 'weather' },
            },
          },
          {
            eventId: 'evt-8',
            sequence: 8,
            chunk: {
              type: 'tool-output-available',
              toolCallId: 'tool-1',
              output: { results: ['sunny'] },
            },
          },
          {
            eventId: 'evt-9',
            sequence: 9,
            chunk: {
              type: 'source-url',
              sourceId: 'source-url-1',
              url: 'https://mui.com',
              title: 'MUI',
            },
          },
          {
            eventId: 'evt-10',
            sequence: 10,
            chunk: {
              type: 'source-document',
              sourceId: 'source-document-1',
              title: 'Docs',
              text: 'The answer came from docs.',
            },
          },
          {
            eventId: 'evt-11',
            sequence: 11,
            chunk: {
              type: 'file',
              mediaType: 'image/png',
              url: 'https://mui.com/logo.png',
              filename: 'logo.png',
            },
          },
          {
            eventId: 'evt-12',
            sequence: 12,
            chunk: {
              type: 'data-weather',
              id: 'data-1',
              data: { city: 'Prague', temperatureC: 12 },
            },
          },
          {
            eventId: 'evt-13',
            sequence: 13,
            chunk: { type: 'start-step' },
          },
          {
            eventId: 'evt-14',
            sequence: 14,
            chunk: { type: 'finish-step' },
          },
          {
            eventId: 'evt-15',
            sequence: 15,
            chunk: { type: 'message-metadata', metadata: { traceId: 'trace-1' } },
          },
          {
            eventId: 'evt-16',
            sequence: 16,
            chunk: { type: 'finish', messageId: 'assistant-1', finishReason: 'stop' },
          },
        ]),
      ),
    });
    const { Wrapper } = createProviderWrapper({
      adapter,
      streamFlushInterval: 32,
    });
    const { result } = renderHook(() => useChat(), { wrapper: Wrapper });

    await act(async () => {
      await result.current.sendMessage({
        conversationId: 'c1',
        parts: [{ type: 'text', text: 'Hello' }],
      });
    });

    expect(result.current.messages).toEqual([
      expect.objectContaining({
        conversationId: 'c1',
        role: 'user',
        status: 'sent',
        parts: [{ type: 'text', text: 'Hello' }],
      }),
      {
        id: 'assistant-1',
        conversationId: 'c1',
        role: 'assistant',
        status: 'sent',
        metadata: { traceId: 'trace-1' },
        parts: [
          { type: 'reasoning', text: 'Thinking', state: 'done' },
          { type: 'text', text: 'Hello world', state: 'done' },
          {
            type: 'tool',
            toolInvocation: {
              toolCallId: 'tool-1',
              toolName: 'search',
              input: { query: 'weather' },
              output: { results: ['sunny'] },
              preliminary: undefined,
              state: 'output-available',
            },
          },
          { type: 'source-url', sourceId: 'source-url-1', url: 'https://mui.com', title: 'MUI' },
          {
            type: 'source-document',
            sourceId: 'source-document-1',
            title: 'Docs',
            text: 'The answer came from docs.',
          },
          {
            type: 'file',
            mediaType: 'image/png',
            url: 'https://mui.com/logo.png',
            filename: 'logo.png',
          },
          {
            type: 'data-weather',
            id: 'data-1',
            data: { city: 'Prague', temperatureC: 12 },
            transient: undefined,
          },
          { type: 'step-start' },
        ],
        createdAt: expect.any(String),
      },
    ]);
  });

  it('loads conversations on mount, subscribes to realtime events, and handles every event type', async () => {
    const cleanup = vi.fn();
    let onEvent: ((event: any) => void) | undefined;
    const initialThreadMessage: ChatMessage = {
      id: 'm1',
      conversationId: 'c1',
      role: 'assistant',
      status: 'sent',
      parts: [{ type: 'text', text: 'Loaded thread' }],
    };
    const initialConversation: ChatConversation = {
      id: 'c1',
      title: 'General',
      unreadCount: 3,
      readState: 'unread',
      participants: [{ id: 'u1', displayName: 'Alex', isOnline: false }],
    };
    const adapter = createAdapter({
      listConversations: vi.fn(async () => ({
        conversations: [initialConversation],
      })),
      listMessages: vi.fn(async ({ conversationId }) => ({
        messages: conversationId === 'c1' ? [initialThreadMessage] : [],
        cursor: undefined,
        hasMore: false,
      })),
      subscribe: vi.fn(({ onEvent: currentOnEvent }) => {
        onEvent = currentOnEvent;
        return cleanup;
      }),
    });
    const { Wrapper } = createProviderWrapper({
      adapter,
      initialActiveConversationId: 'c1',
    });
    const { result, unmount } = renderHook(() => useChat(), { wrapper: Wrapper });

    await waitFor(() => {
      expect(result.current.conversations).toHaveLength(1);
      expect(result.current.messages).toEqual([initialThreadMessage]);
    });

    expect(adapter.listConversations).toHaveBeenCalledTimes(1);
    expect(adapter.subscribe).toHaveBeenCalledTimes(1);

    act(() => {
      onEvent?.({
        type: 'message-updated',
        message: {
          ...initialThreadMessage,
          parts: [{ type: 'text', text: 'Updated thread' }],
        } satisfies ChatMessage,
      });
      onEvent?.({
        type: 'message-updated',
        message: {
          id: 'm2',
          conversationId: 'c1',
          role: 'assistant',
          status: 'sent',
          parts: [{ type: 'text', text: 'Added via update' }],
        } satisfies ChatMessage,
      });
      onEvent?.({
        type: 'message-removed',
        messageId: 'm2',
        conversationId: 'c1',
      });
      onEvent?.({
        type: 'conversation-added',
        conversation: {
          id: 'c2',
          title: 'Support',
          unreadCount: 1,
        } satisfies ChatConversation,
      });
      onEvent?.({
        type: 'conversation-updated',
        conversation: {
          id: 'c2',
          title: 'Support updated',
          unreadCount: 2,
        } satisfies ChatConversation,
      });
      onEvent?.({
        type: 'conversation-updated',
        conversation: {
          id: 'c3',
          title: 'Sales',
        } satisfies ChatConversation,
      });
      onEvent?.({
        type: 'read',
        conversationId: 'c1',
      });
      onEvent?.({
        type: 'presence',
        userId: 'u1',
        isOnline: true,
      });
      onEvent?.({
        type: 'typing',
        conversationId: 'c1',
        userId: 'u1',
        isTyping: true,
      });
    });

    expect(result.current.messages).toEqual([
      {
        ...initialThreadMessage,
        parts: [{ type: 'text', text: 'Updated thread' }],
      },
    ]);
    expect(result.current.conversations).toEqual([
      {
        id: 'c1',
        title: 'General',
        unreadCount: 0,
        readState: 'read',
        participants: [{ id: 'u1', displayName: 'Alex', isOnline: true }],
      },
      {
        id: 'c2',
        title: 'Support updated',
        unreadCount: 2,
      },
      {
        id: 'c3',
        title: 'Sales',
      },
    ]);

    act(() => {
      onEvent?.({
        type: 'conversation-removed',
        conversationId: 'c1',
      });
    });

    expect(result.current.activeConversationId).toBeUndefined();
    expect(result.current.messages).toEqual([]);
    expect(result.current.conversations).toEqual([
      {
        id: 'c2',
        title: 'Support updated',
        unreadCount: 2,
      },
      {
        id: 'c3',
        title: 'Sales',
      },
    ]);

    unmount();

    expect(cleanup).toHaveBeenCalledTimes(1);
  });

  it('loads the active conversation thread and prepends more history', async () => {
    const newestMessage: ChatMessage = {
      id: 'm2',
      conversationId: 'c1',
      role: 'assistant',
      status: 'sent',
      parts: [{ type: 'text', text: 'Newest' }],
    };
    const olderMessage: ChatMessage = {
      id: 'm1',
      conversationId: 'c1',
      role: 'user',
      status: 'sent',
      parts: [{ type: 'text', text: 'Older' }],
    };
    const adapter = createAdapter({
      listMessages: vi.fn(async ({ conversationId, cursor }) => {
        if (conversationId === 'c1' && cursor == null) {
          return {
            messages: [newestMessage],
            cursor: 'cursor-1',
            hasMore: true,
          };
        }

        return {
          messages: [olderMessage],
          cursor: undefined,
          hasMore: false,
        };
      }),
    });
    const { Wrapper } = createProviderWrapper({
      adapter,
      initialActiveConversationId: 'c1',
    });
    const { result } = renderHook(() => useChat(), { wrapper: Wrapper });

    await waitFor(() => {
      expect(result.current.messages.map((message) => message.id)).toEqual(['m2']);
    });

    expect(result.current.hasMoreHistory).toBe(true);

    await act(async () => {
      await result.current.loadMoreHistory();
    });

    expect(result.current.messages.map((message) => message.id)).toEqual(['m1', 'm2']);
    expect(result.current.hasMoreHistory).toBe(false);
  });

  it('reports the initial history load as pending from the first render, mirrored by useChatStatus', async () => {
    let resolveListMessages!: (value: any) => void;
    const adapter = createAdapter({
      listMessages: vi.fn(
        () =>
          new Promise<any>((resolve) => {
            resolveListMessages = resolve;
          }),
      ),
    });
    const { Wrapper } = createProviderWrapper({
      adapter,
      initialActiveConversationId: 'c1',
    });

    const observed: Array<[boolean, string]> = [];
    const { result } = renderHook(
      () => {
        const chat = useChat();
        const status = useChatStatus();
        observed.push([chat.isLoadingHistory, chat.historyStatus]);
        return { chat, status };
      },
      { wrapper: Wrapper },
    );

    // The first committed frame must not look like an empty, settled conversation.
    expect(observed[0]).toEqual([true, 'loading']);
    expect(result.current.status.isLoadingHistory).toBe(true);
    expect(result.current.status.historyStatus).toBe('loading');

    await act(async () => {
      resolveListMessages({
        messages: [
          {
            id: 'm1',
            conversationId: 'c1',
            role: 'user',
            status: 'sent',
            parts: [{ type: 'text', text: 'Hello' }],
          },
        ],
        cursor: undefined,
        hasMore: false,
      });
    });

    expect(result.current.chat.isLoadingHistory).toBe(false);
    expect(result.current.chat.historyStatus).toBe('loaded');
    expect(result.current.status.isLoadingHistory).toBe(false);
    expect(result.current.status.historyStatus).toBe('loaded');
    expect(result.current.chat.messages.map((message) => message.id)).toEqual(['m1']);
    expect(observed).not.toContainEqual([false, 'idle']);
  });

  it('reports historyStatus "loaded" with no messages for an empty conversation', async () => {
    const adapter = createAdapter({
      listMessages: vi.fn(async () => ({ messages: [], cursor: undefined, hasMore: false })),
    });
    const { Wrapper } = createProviderWrapper({ adapter, initialActiveConversationId: 'c1' });

    const { result } = renderHook(() => useChat(), { wrapper: Wrapper });

    await waitFor(() => {
      expect(result.current.historyStatus).toBe('loaded');
    });
    expect(result.current.messages).toEqual([]);
  });

  it('keeps historyStatus "idle" when there is no history to load', () => {
    const { Wrapper: NoLoader } = createProviderWrapper({
      adapter: createAdapter(),
      initialActiveConversationId: 'c1',
    });
    const { result: withoutLoader } = renderHook(() => useChat(), { wrapper: NoLoader });
    expect(withoutLoader.current.historyStatus).toBe('idle');
    expect(withoutLoader.current.isLoadingHistory).toBe(false);

    const { Wrapper: NoConversation } = createProviderWrapper({
      adapter: createAdapter({ listMessages: vi.fn() }),
    });
    const { result: withoutConversation } = renderHook(() => useChat(), {
      wrapper: NoConversation,
    });
    expect(withoutConversation.current.historyStatus).toBe('idle');
    expect(withoutConversation.current.isLoadingHistory).toBe(false);
  });

  it('does not double-fire loadConversationMessages on initial mount with initialActiveConversationId', async () => {
    const adapter = createAdapter({
      listMessages: vi.fn(async () => ({
        messages: [],
        cursor: undefined,
        hasMore: false,
      })),
    });
    const { Wrapper } = createProviderWrapper({
      adapter,
      initialActiveConversationId: 'c1',
    });
    const { result } = renderHook(() => useChat(), { wrapper: Wrapper });

    await waitFor(() => {
      expect(adapter.listMessages).toHaveBeenCalled();
    });

    // Wait one extra microtask + animation frame so any redundant secondary
    // effect has a chance to fire before we assert call count.
    await act(async () => {
      await new Promise((resolve) => {
        setTimeout(resolve, 0);
      });
    });

    expect(result.current.activeConversationId).toBe('c1');
    expect(adapter.listMessages).toHaveBeenCalledTimes(1);
    expect(adapter.listMessages).toHaveBeenCalledWith(
      expect.objectContaining({ conversationId: 'c1', direction: 'backward' }),
    );
  });

  it('switches conversations, aborts active streaming, and loads the new thread', async () => {
    const adapter = createAdapter({
      listMessages: vi.fn(async ({ conversationId }) => {
        const message: ChatMessage = {
          id: `${conversationId}-message`,
          conversationId,
          role: 'assistant',
          status: 'sent',
          parts: [{ type: 'text', text: `Thread ${conversationId}` }],
        };

        return {
          messages: [message],
          cursor: undefined,
          hasMore: false,
        };
      }),
      sendMessage: vi.fn(async () => createPendingStream()),
      stop: vi.fn(),
    });
    const { Wrapper } = createProviderWrapper({
      adapter,
      initialActiveConversationId: 'c1',
    });
    const { result } = renderHook(() => useChat(), { wrapper: Wrapper });

    await waitFor(() => {
      expect(result.current.messages.map((message) => message.id)).toEqual(['c1-message']);
    });

    act(() => {
      void result.current.sendMessage({
        parts: [{ type: 'text', text: 'While streaming' }],
      });
    });

    await waitFor(() => {
      expect(result.current.isStreaming).toBe(true);
    });

    await act(async () => {
      await result.current.setActiveConversation('c2');
    });

    expect(adapter.stop).toHaveBeenCalledTimes(1);
    expect(result.current.activeConversationId).toBe('c2');
    expect(result.current.messages.map((message) => message.id)).toEqual(['c2-message']);
  });

  it('aborts active streaming when the controlled activeConversationId changes', async () => {
    const signals: AbortSignal[] = [];
    const adapter = createAdapter({
      sendMessage: vi.fn(async ({ signal }) => {
        signals.push(signal);
        return createPendingStream();
      }),
      stop: vi.fn(),
    });
    const { Wrapper, setProps } = createProviderWrapper({
      adapter,
      activeConversationId: 'c1',
    });
    const { result, rerender } = renderHook(() => useChat(), { wrapper: Wrapper });

    act(() => {
      void result.current.sendMessage({ parts: [{ type: 'text', text: 'While streaming' }] });
    });

    await waitFor(() => {
      expect(result.current.isStreaming).toBe(true);
    });

    setProps({ adapter, activeConversationId: 'c2' });
    rerender();

    await waitFor(() => {
      expect(result.current.activeConversationId).toBe('c2');
    });
    expect(signals[0].aborted).toBe(true);
    expect(adapter.stop).toHaveBeenCalledTimes(1);

    // The new conversation accepts sends again.
    await act(async () => {
      void result.current.sendMessage({ parts: [{ type: 'text', text: 'In c2' }] });
    });
    await waitFor(() => {
      expect(adapter.sendMessage).toHaveBeenCalledTimes(2);
    });
  });

  describe('switching the conversation while a new chat streams its first reply', () => {
    function renderStreamingChat({
      controlledMessages = false,
      controlledActiveConversation = true,
      adapter: adapterOverrides,
      ...props
    }: Partial<Omit<ChatProviderProps, 'children' | 'adapter'>> & {
      controlledMessages?: boolean;
      controlledActiveConversation?: boolean;
      adapter?: Partial<ChatAdapter>;
    } = {}) {
      const stream = createControlledStream();
      const signals: AbortSignal[] = [];
      const adapter = createAdapter({
        sendMessage: vi.fn(async ({ signal }) => {
          signals.push(signal);
          return stream.stream;
        }),
        stop: vi.fn(),
        ...adapterOverrides,
      });
      let messages: ChatMessage[] = [];
      const getProps = (
        overrides: Partial<ChatProviderProps> = {},
      ): Omit<ChatProviderProps, 'children'> => ({
        adapter,
        ...(controlledActiveConversation ? { activeConversationId: undefined } : {}),
        ...(controlledMessages
          ? {
              messages,
              onMessagesChange: (next: ChatMessage[]) => {
                messages = next;
              },
            }
          : {}),
        ...props,
        ...overrides,
      });
      const { Wrapper, setProps } = createProviderWrapper(getProps());
      const { result, rerender } = renderHook(() => ({ chat: useChat(), store: useChatStore() }), {
        wrapper: Wrapper,
      });

      return {
        adapter,
        stream,
        signals,
        result,
        getMessages: () => (controlledMessages ? messages : result.current.chat.messages),
        async send() {
          act(() => {
            void result.current.chat.sendMessage({ parts: [{ type: 'text', text: 'New chat' }] });
          });
          await waitFor(() => {
            expect(result.current.chat.isStreaming).toBe(true);
          });
        },
        render(overrides: Partial<ChatProviderProps>) {
          setProps(getProps(overrides));
          rerender();
        },
        async switchTo(overrides: Partial<ChatProviderProps>) {
          setProps(getProps(overrides));
          rerender();
          await waitFor(() => {
            expect(result.current.chat.activeConversationId).toBe(overrides.activeConversationId);
          });
        },
        async finish() {
          await act(async () => {
            await stream.enqueue({ type: 'text-delta', id: 'text-1', delta: ' there' });
            await stream.enqueue({ type: 'finish', messageId: 'assistant-new' });
          });
          await waitFor(() => {
            expect(result.current.chat.isStreaming).toBe(false);
          });
        },
      };
    }

    async function startReply(
      stream: ReturnType<typeof createControlledStream>,
      conversationId?: string,
    ) {
      await act(async () => {
        await stream.enqueue({ type: 'start', messageId: 'assistant-new', conversationId });
        await stream.enqueue({ type: 'text-start', id: 'text-1' });
        await stream.enqueue({ type: 'text-delta', id: 'text-1', delta: 'Hi' });
      });
    }

    function expectReplyIn(messages: ChatMessage[], conversationId: string) {
      expect(messages.map((message) => [message.role, message.conversationId])).toEqual([
        ['user', conversationId],
        ['assistant', conversationId],
      ]);
      expect(messages[1].parts).toEqual([
        expect.objectContaining({ type: 'text', text: 'Hi there' }),
      ]);
    }

    it.each([
      ['uncontrolled', false],
      ['controlled', true],
    ])(
      'stops the stream when neither signal is present (%s messages)',
      async (_, controlledMessages) => {
        const view = renderStreamingChat({ controlledMessages });
        await view.send();
        await startReply(view.stream);

        await view.switchTo({ activeConversationId: 'c-existing' });

        expect(view.signals[0].aborted).toBe(true);
        expect(view.adapter.stop).toHaveBeenCalledTimes(1);
        expect(view.result.current.chat.isStreaming).toBe(false);
        expect(view.getMessages().filter((message) => message.status === 'streaming')).toEqual([]);
      },
    );

    it.each([
      ['uncontrolled', false],
      ['controlled', true],
    ])(
      'keeps the stream when the parent opens the conversation reported on `start` (%s messages)',
      async (_, controlledMessages) => {
        const listMessages = vi.fn(async () => ({ messages: [] }));
        const view = renderStreamingChat({ controlledMessages, adapter: { listMessages } });
        await view.send();
        await startReply(view.stream, 'c-new');

        await view.switchTo({ activeConversationId: 'c-new' });

        expect(view.signals[0].aborted).toBe(false);
        expect(view.adapter.stop).not.toHaveBeenCalled();
        expect(view.result.current.chat.isStreaming).toBe(true);
        expect(view.result.current.store.state.streamingConversationId).toBe('c-new');
        expect(listMessages).not.toHaveBeenCalled();

        await view.finish();
        expectReplyIn(view.getMessages(), 'c-new');
      },
    );

    it.each(['c-new', ''])(
      'stops the stream when the parent opens another conversation than the one reported on `start` (%j)',
      async (reportedConversationId) => {
        const view = renderStreamingChat({ conversations: [] });
        await view.send();
        await startReply(view.stream, reportedConversationId);

        // The reported id wins over a conversation added during the reply.
        await view.switchTo({
          activeConversationId: 'c-added',
          conversations: [{ id: 'c-added' }],
        });

        expect(view.signals[0].aborted).toBe(true);
        expect(view.result.current.chat.isStreaming).toBe(false);
      },
    );

    it('keeps the stream when the parent opens the conversation reported on an enveloped `start`', async () => {
      const view = renderStreamingChat();
      await view.send();
      await act(async () => {
        await view.stream.enqueue({
          sequence: 1,
          chunk: { type: 'start', messageId: 'assistant-new', conversationId: 'c-new' },
        });
        await view.stream.enqueue({ type: 'text-start', id: 'text-1' });
        await view.stream.enqueue({ type: 'text-delta', id: 'text-1', delta: 'Hi' });
      });

      await view.switchTo({ activeConversationId: 'c-new' });

      expect(view.signals[0].aborted).toBe(false);
      await view.finish();
      expectReplyIn(view.getMessages(), 'c-new');
    });

    it.each([
      ['uncontrolled', false],
      ['controlled', true],
    ])(
      'keeps the stream when the parent adds the conversation to `conversations` as it opens it (%s messages)',
      async (_, controlledMessages) => {
        const existing = { id: 'c-existing' };
        const view = renderStreamingChat({ controlledMessages, conversations: [existing] });
        await view.send();
        await startReply(view.stream);

        await view.switchTo({
          activeConversationId: 'c-new',
          conversations: [existing, { id: 'c-new' }],
        });

        expect(view.signals[0].aborted).toBe(false);
        expect(view.result.current.store.state.streamingConversationId).toBe('c-new');

        await view.finish();
        expectReplyIn(view.getMessages(), 'c-new');
      },
    );

    it('keeps the stream when a realtime `conversation-added` announced the conversation', async () => {
      let onEvent: (event: ChatRealtimeEvent) => void = () => {};
      const view = renderStreamingChat({
        adapter: {
          subscribe: ({ onEvent: handler }) => {
            onEvent = handler;
            return () => {};
          },
        },
      });
      await view.send();
      await startReply(view.stream);

      act(() => {
        onEvent({ type: 'conversation-added', conversation: { id: 'c-new' } });
      });
      await view.switchTo({ activeConversationId: 'c-new' });

      expect(view.signals[0].aborted).toBe(false);
      await view.finish();
      expectReplyIn(view.getMessages(), 'c-new');
    });

    it('stops the stream and loads the history when the opened conversation was loaded by `listConversations` during the reply', async () => {
      let resolveConversations: (value: { conversations: ChatConversation[] }) => void = () => {};
      const historyMessage: ChatMessage = {
        id: 'history',
        role: 'assistant',
        conversationId: 'c-existing',
        parts: [{ type: 'text', text: 'Existing conversation' }],
      };
      const listMessages = vi.fn(async () => ({ messages: [historyMessage] }));
      const view = renderStreamingChat({
        adapter: {
          listConversations: () =>
            new Promise((resolve) => {
              resolveConversations = resolve;
            }),
          listMessages,
        },
      });
      await view.send();

      await act(async () => {
        resolveConversations({ conversations: [{ id: 'c-existing' }] });
      });
      await view.switchTo({ activeConversationId: 'c-existing' });

      expect(view.signals[0].aborted).toBe(true);
      expect(listMessages).toHaveBeenCalledExactlyOnceWith({
        conversationId: 'c-existing',
        direction: 'backward',
      });
      await waitFor(() => expect(view.getMessages()).toEqual([historyMessage]));
    });

    it.each([false, true])(
      'keeps an adapter-backed regeneration only with adoption evidence (added conversation: %s)',
      async (addedConversation) => {
        const stream = createControlledStream();
        const onFinish = vi.fn();
        const signals: AbortSignal[] = [];
        const view = renderStreamingChat({
          conversations: [],
          initialMessages: [
            { id: 'user-new', role: 'user', parts: [{ type: 'text', text: 'New chat' }] },
            {
              id: 'assistant-old',
              role: 'assistant',
              parts: [{ type: 'text', text: 'Old reply' }],
            },
          ],
          onFinish,
          adapter: {
            regenerate: vi.fn(async ({ signal }) => {
              signals.push(signal);
              return stream.stream;
            }),
          },
        });
        act(() => {
          void view.result.current.chat.regenerate('assistant-old');
        });
        expect(view.adapter.regenerate).toHaveBeenCalledTimes(1);
        expect(view.result.current.chat.isStreaming).toBe(true);

        await view.switchTo({
          activeConversationId: 'c-new',
          conversations: addedConversation ? [{ id: 'c-new' }] : [],
        });

        expect(signals[0].aborted).toBe(!addedConversation);
        expect(view.result.current.store.state.streamingConversationId).toBe(
          addedConversation ? 'c-new' : undefined,
        );
        if (addedConversation) {
          await startReply(stream, 'c-new');
          await act(async () => {
            await stream.enqueue({ type: 'finish', messageId: 'assistant-new' });
          });
        }
        const reply = view.getMessages().find((message) => message.id === 'assistant-new');
        expect(reply?.conversationId).toBe(addedConversation ? 'c-new' : undefined);
        expect(view.result.current.chat.isStreaming).toBe(false);
        expect(onFinish).toHaveBeenCalledExactlyOnceWith(
          expect.objectContaining({ isAbort: !addedConversation }),
        );
      },
    );

    it('keeps the stream when `setActiveConversation` opens the conversation reported on `start`', async () => {
      const listMessages = vi.fn(async () => ({ messages: [] }));
      const view = renderStreamingChat({
        controlledActiveConversation: false,
        adapter: { listMessages },
      });
      await view.send();
      await startReply(view.stream, 'c-new');

      await act(async () => {
        await view.result.current.chat.setActiveConversation('c-new');
      });

      expect(view.result.current.chat.activeConversationId).toBe('c-new');
      expect(view.signals[0].aborted).toBe(false);
      expect(view.result.current.store.state.streamingConversationId).toBe('c-new');
      expect(listMessages).not.toHaveBeenCalled();

      await view.finish();
      expectReplyIn(view.getMessages(), 'c-new');
    });

    it.each(['controlled', 'imperative'])(
      'replays held messages before a kept stream during %s navigation',
      async (mode) => {
        let onEvent: ChatSubscribeInput['onEvent'] = () => {};
        const listMessages = vi.fn(async () => ({ messages: [] }));
        const view = renderStreamingChat({
          controlledActiveConversation: mode === 'controlled',
          adapter: {
            listMessages,
            subscribe({ onEvent: handler }) {
              onEvent = handler;
              return () => {};
            },
          },
        });
        const open = (activeConversationId: string | undefined) =>
          mode === 'controlled'
            ? view.switchTo({ activeConversationId })
            : act(() => view.result.current.chat.setActiveConversation(activeConversationId));

        await open('c1');
        const message: ChatMessage = { id: 'm1', conversationId: 'c-new', role: 'user', parts: [] };
        act(() => {
          onEvent({ type: 'message-added', message });
          // Held copies of the reply and of its prompt, in the opposite order.
          onEvent({
            type: 'message-added',
            message: { ...message, id: 'assistant-new', role: 'assistant' },
          });
          onEvent({ type: 'message-added', message: { ...message, id: 'user' } });
        });
        await open(undefined);
        const parts = [{ type: 'text' as const, text: 'New chat' }];
        act(() => {
          void view.result.current.chat.sendMessage({ id: 'user', parts });
        });
        await startReply(view.stream, 'c-new');
        listMessages.mockClear();
        await open('c-new');

        expect(listMessages).not.toHaveBeenCalled();
        expect(view.getMessages()[0]).toEqual(message);
        expect(view.getMessages()[1]).toMatchObject({ id: 'user', parts });
        await view.finish();
        expectReplyIn(view.getMessages().slice(1), 'c-new');

        act(() => onEvent({ type: 'message-updated', message }));
        act(() => view.result.current.store.removeMessage('m1'));
        await open('c1');
        await open('c-new');
        expect(view.getMessages()).toEqual([]);
      },
    );

    it('does not mix held messages when a listener opens another conversation while the stream is adopted', async () => {
      let onEvent: ChatSubscribeInput['onEvent'] = () => {};
      const view = renderStreamingChat({
        controlledActiveConversation: false,
        adapter: {
          subscribe({ onEvent: handler }) {
            onEvent = handler;
            return () => {};
          },
        },
      });
      const { chat, store } = view.result.current;
      await act(() => chat.setActiveConversation('c1'));
      const message: ChatMessage = { id: 'held', conversationId: 'c-new', role: 'user', parts: [] };
      act(() => {
        onEvent({ type: 'message-added', message });
        onEvent({
          type: 'message-added',
          message: { ...message, id: 'other', conversationId: 'c-other' },
        });
      });
      await act(() => chat.setActiveConversation(undefined));
      await view.send();
      await startReply(view.stream, 'c-new');
      const unsubscribe = store.subscribe((state) => {
        if (state.streamingConversationId === 'c-new') {
          unsubscribe();
          void chat.setActiveConversation('c-other');
        }
      });
      await act(() => chat.setActiveConversation('c-new'));
      unsubscribe();

      expect(store.state.activeConversationId).toBe('c-other');
      expect(view.getMessages().map((item) => item.id)).toEqual(['other']);
    });

    it('opens the requested conversation when aborting the stream removes the previous one', async () => {
      let onEvent: ChatSubscribeInput['onEvent'] = () => {};
      const listMessages = vi.fn(async () => ({ messages: [] }));
      const view = renderStreamingChat({
        controlledActiveConversation: false,
        initialActiveConversationId: 'c1',
        adapter: {
          listMessages,
          subscribe({ onEvent: handler }) {
            onEvent = handler;
            return () => {};
          },
        },
      });
      await view.send();
      view.signals[0].addEventListener('abort', () => {
        onEvent({ type: 'conversation-removed', conversationId: 'c1' });
      });
      listMessages.mockClear();
      await act(() => view.result.current.chat.setActiveConversation('c2'));

      expect(view.result.current.chat.activeConversationId).toBe('c2');
      expect(listMessages).toHaveBeenCalledTimes(1);
      expect(listMessages).toHaveBeenCalledWith(expect.objectContaining({ conversationId: 'c2' }));
    });

    it('stops a kept stream when a change listener redirects through the store', async () => {
      const listMessages = vi.fn(async () => ({ messages: [] }));
      const view = renderStreamingChat({
        controlledActiveConversation: false,
        adapter: { listMessages },
        onActiveConversationChange(id) {
          if (id === 'c-new') {
            view.result.current.store.setActiveConversation('c-other');
          }
        },
      });
      await view.send();
      await startReply(view.stream, 'c-new');
      await act(() => view.result.current.chat.setActiveConversation('c-new'));

      expect(view.result.current.chat.activeConversationId).toBe('c-other');
      expect(view.signals[0].aborted).toBe(true);
      expect(listMessages).toHaveBeenCalledTimes(1);
      expect(listMessages).toHaveBeenCalledWith(
        expect.objectContaining({ conversationId: 'c-other' }),
      );
      expect(view.getMessages()).toEqual([]);
    });

    it('stops a kept stream when a realtime `conversation-removed` removes its conversation', async () => {
      let onEvent: (event: ChatRealtimeEvent) => void = () => {};
      const view = renderStreamingChat({
        controlledActiveConversation: false,
        adapter: {
          subscribe: ({ onEvent: handler }) => {
            onEvent = handler;
            return () => {};
          },
        },
      });
      await view.send();
      await startReply(view.stream, 'c-new');
      await act(async () => {
        await view.result.current.chat.setActiveConversation('c-new');
      });
      expect(view.signals[0].aborted).toBe(false);

      act(() => {
        onEvent({ type: 'conversation-removed', conversationId: 'c-new' });
      });

      expect(view.signals[0].aborted).toBe(true);
      expect(view.result.current.chat.activeConversationId).toBe(undefined);
      expect(view.result.current.chat.isStreaming).toBe(false);
      expect(view.result.current.chat.messages).toEqual([]);
    });

    it('stops the stream when the target only matches an inherited property name', async () => {
      const view = renderStreamingChat({ controlledActiveConversation: false });
      await view.send();
      await startReply(view.stream);

      await act(async () => {
        await view.result.current.chat.setActiveConversation('constructor');
      });

      expect(view.signals[0].aborted).toBe(true);
    });

    it.each(['c-existing', 'constructor'])(
      'stops the stream when the target was first seen through a realtime `conversation-updated` (%s)',
      async (conversationId) => {
        let onEvent: (event: ChatRealtimeEvent) => void = () => {};
        const view = renderStreamingChat({
          adapter: {
            subscribe: ({ onEvent: handler }) => {
              onEvent = handler;
              return () => {};
            },
          },
        });
        await view.send();
        await startReply(view.stream);

        act(() => {
          onEvent({ type: 'conversation-updated', conversation: { id: conversationId } });
        });
        await view.switchTo({ activeConversationId: conversationId });

        expect(view.signals[0].aborted).toBe(true);
      },
    );

    it('stops the stream when the target was added before the message was sent, even with an inherited property name', async () => {
      let onEvent: (event: ChatRealtimeEvent) => void = () => {};
      const view = renderStreamingChat({
        controlledActiveConversation: false,
        adapter: {
          subscribe: ({ onEvent: handler }) => {
            onEvent = handler;
            return () => {};
          },
        },
      });
      act(() => {
        onEvent({ type: 'conversation-added', conversation: { id: 'constructor' } });
      });
      await view.send();
      await startReply(view.stream);

      await act(async () => {
        await view.result.current.chat.setActiveConversation('constructor');
      });

      expect(view.signals[0].aborted).toBe(true);
    });

    it('reports the kept conversation to `onFinish` when the kept stream is stopped', async () => {
      const onFinish = vi.fn();
      const view = renderStreamingChat({ onFinish });
      await view.send();
      await startReply(view.stream, 'c-new');
      await view.switchTo({ activeConversationId: 'c-new' });

      await view.switchTo({ activeConversationId: 'c-other' });

      await waitFor(() => {
        expect(onFinish).toHaveBeenCalledTimes(1);
      });
      expect(onFinish.mock.calls[0][0]).toMatchObject({
        isAbort: true,
        message: { id: 'assistant-new', conversationId: 'c-new' },
      });
    });

    it('does not relabel the messages of a conversation opened right after the kept one', async () => {
      const view = renderStreamingChat({ controlledMessages: true });
      await view.send();
      await startReply(view.stream, 'c-new');
      const keptMessages = view.getMessages();
      const otherMessages: ChatMessage[] = [{ id: 'other-1', role: 'user', parts: [] }];

      // Both renders happen before the deferred relabel runs.
      view.render({ activeConversationId: 'c-new', messages: keptMessages });
      view.render({ activeConversationId: 'c-other', messages: otherMessages });
      await waitFor(() => {
        expect(view.signals[0].aborted).toBe(true);
      });

      expect(view.result.current.chat.messages).toEqual(otherMessages);
    });

    it('keeps the stream when `listConversations` also returns a conversation added during the reply', async () => {
      let onEvent: (event: ChatRealtimeEvent) => void = () => {};
      let resolveConversations: (value: { conversations: ChatConversation[] }) => void = () => {};
      const view = renderStreamingChat({
        adapter: {
          subscribe: ({ onEvent: handler }) => {
            onEvent = handler;
            return () => {};
          },
          listConversations: () =>
            new Promise((resolve) => {
              resolveConversations = resolve;
            }),
        },
      });
      await view.send();
      await startReply(view.stream);

      act(() => {
        onEvent({ type: 'conversation-added', conversation: { id: 'c-new' } });
      });
      await act(async () => {
        resolveConversations({ conversations: [{ id: 'c-existing' }, { id: 'c-new' }] });
      });
      await view.switchTo({ activeConversationId: 'c-new' });

      expect(view.signals[0].aborted).toBe(false);
    });

    it('passes the conversation reported on `start` to a reconnect before any switch', async () => {
      const view = renderStreamingChat({
        adapter: { reconnectToStream: vi.fn(async () => createPendingStream()) },
      });
      await view.send();
      await startReply(view.stream, 'c-new');

      await act(async () => {
        await view.stream.close();
      });

      await waitFor(() => {
        expect(view.adapter.reconnectToStream).toHaveBeenCalledWith(
          expect.objectContaining({ conversationId: 'c-new', messageId: 'assistant-new' }),
        );
      });
    });

    it('keeps the stream for a conversation added as `__proto__`', async () => {
      const view = renderStreamingChat({ conversations: [] });
      await view.send();
      await startReply(view.stream);

      await view.switchTo({
        activeConversationId: '__proto__',
        conversations: [{ id: '__proto__' }],
      });

      expect(view.signals[0].aborted).toBe(false);
    });

    it('does not keep a stream stopped just before the switch', async () => {
      const listMessages = vi.fn(async () => ({ messages: [] }));
      const view = renderStreamingChat({
        controlledActiveConversation: false,
        adapter: { listMessages },
      });
      await view.send();
      await startReply(view.stream, 'c-new');

      await act(async () => {
        view.result.current.chat.stopStreaming();
        await view.result.current.chat.setActiveConversation('c-new');
      });

      expect(view.signals[0].aborted).toBe(true);
      expect(listMessages).toHaveBeenCalledWith(
        expect.objectContaining({ conversationId: 'c-new' }),
      );
    });

    it('does not keep a stream that already finished when `onFinish` opens its conversation', async () => {
      const listMessages = vi.fn(async () => ({ messages: [] }));
      const view = renderStreamingChat({
        controlledActiveConversation: false,
        adapter: { listMessages },
        onFinish: () => {
          void view.result.current.chat.setActiveConversation('c-new');
        },
      });
      await view.send();
      await startReply(view.stream, 'c-new');

      await view.finish();

      await waitFor(() => {
        expect(listMessages).toHaveBeenCalledWith(
          expect.objectContaining({ conversationId: 'c-new' }),
        );
      });
      expect(view.result.current.chat.activeConversationId).toBe('c-new');
      expect(view.result.current.chat.isStreaming).toBe(false);
    });

    it('keeps a kept stream in its conversation across a reconnect', async () => {
      const reconnectSignals: AbortSignal[] = [];
      const reconnectStream = createControlledStream();
      const view = renderStreamingChat({
        adapter: {
          reconnectToStream: vi.fn(async ({ signal }) => {
            reconnectSignals.push(signal);
            return reconnectStream.stream;
          }),
        },
      });
      await view.send();
      await startReply(view.stream, 'c-new');
      await view.switchTo({ activeConversationId: 'c-new' });

      // The first stream ends without a terminal chunk, so the run reconnects.
      await act(async () => {
        await view.stream.close();
      });
      await waitFor(() => {
        expect(view.adapter.reconnectToStream).toHaveBeenCalledTimes(1);
      });
      expect(view.adapter.reconnectToStream).toHaveBeenCalledWith(
        expect.objectContaining({ conversationId: 'c-new', messageId: 'assistant-new' }),
      );
      expect(view.result.current.store.state.streamingConversationId).toBe('c-new');

      await act(async () => {
        await reconnectStream.enqueue({ type: 'start', messageId: 'assistant-new' });
        await reconnectStream.enqueue({ type: 'text-delta', id: 'resumed', delta: ' there' });
      });
      await waitFor(() => {
        expect(view.getMessages()).toContainEqual(
          expect.objectContaining({
            id: 'assistant-new',
            conversationId: 'c-new',
            parts: expect.arrayContaining([expect.objectContaining({ text: ' there' })]),
          }),
        );
      });

      await view.switchTo({ activeConversationId: 'c-other' });

      expect(reconnectSignals[0].aborted).toBe(true);
      expect(view.adapter.stop).toHaveBeenCalledTimes(1);
    });

    it('keeps the run scoped when `onMessagesChange` opens its conversation synchronously', async () => {
      let didSwitch = false;
      const view = renderStreamingChat({
        controlledActiveConversation: false,
        conversations: [],
        onMessagesChange: (messages) => {
          if (!didSwitch && messages.some((message) => message.id === 'assistant-new')) {
            didSwitch = true;
            void view.result.current.chat.setActiveConversation('c-a');
          }
        },
      });
      await view.send();
      view.render({ conversations: [{ id: 'c-a' }, { id: 'c-b' }] });

      await startReply(view.stream);

      expect(view.result.current.chat.activeConversationId).toBe('c-a');
      expect(view.result.current.store.state.streamingConversationId).toBe('c-a');

      await act(async () => {
        await view.result.current.chat.setActiveConversation('c-b');
      });
      expect(view.signals[0].aborted).toBe(true);
    });

    it('keeps a run waiting to reconnect when its conversation is opened', async () => {
      const listMessages = vi.fn(async () => ({ messages: [] }));
      const view = renderStreamingChat({
        controlledActiveConversation: false,
        adapter: { listMessages, reconnectToStream: vi.fn(async () => createPendingStream()) },
        onMessagesChange: (messages) => {
          if (messages.some((message) => message.status === 'error')) {
            // Runs after the stream has disconnected and before the reconnect starts.
            queueMicrotask(() => {
              void view.result.current.chat.setActiveConversation('c-new');
            });
          }
        },
      });
      await view.send();
      await startReply(view.stream, 'c-new');

      await act(async () => {
        await view.stream.close();
      });

      await waitFor(() => {
        expect(view.adapter.reconnectToStream).toHaveBeenCalledWith(
          expect.objectContaining({ conversationId: 'c-new' }),
        );
      });
      expect(view.signals[0].aborted).toBe(false);
      expect(view.result.current.chat.activeConversationId).toBe('c-new');
      expect(view.result.current.store.state.streamingConversationId).toBe('c-new');
      expect(listMessages).not.toHaveBeenCalled();
    });

    it('keeps the stream for a conversation added during the reply, dropped by `listConversations`, then updated', async () => {
      let onEvent: (event: ChatRealtimeEvent) => void = () => {};
      let resolveConversations: (value: { conversations: ChatConversation[] }) => void = () => {};
      const view = renderStreamingChat({
        adapter: {
          subscribe: ({ onEvent: handler }) => {
            onEvent = handler;
            return () => {};
          },
          listConversations: () =>
            new Promise((resolve) => {
              resolveConversations = resolve;
            }),
        },
      });
      await view.send();
      await startReply(view.stream);

      act(() => {
        onEvent({ type: 'conversation-added', conversation: { id: 'c-new' } });
      });
      await act(async () => {
        resolveConversations({ conversations: [{ id: 'c-existing' }] });
      });
      act(() => {
        onEvent({ type: 'conversation-updated', conversation: { id: 'c-new', title: 'New' } });
      });
      await view.switchTo({ activeConversationId: 'c-new' });

      expect(view.signals[0].aborted).toBe(false);
    });

    it('keeps the stream for a conversation added as `__proto__` and then updated', async () => {
      let onEvent: (event: ChatRealtimeEvent) => void = () => {};
      const view = renderStreamingChat({
        conversations: [],
        adapter: {
          subscribe: ({ onEvent: handler }) => {
            onEvent = handler;
            return () => {};
          },
        },
      });
      await view.send();
      await startReply(view.stream);
      view.render({ conversations: [{ id: '__proto__' }] });

      act(() => {
        onEvent({ type: 'conversation-updated', conversation: { id: '__proto__', title: 'New' } });
      });
      await view.switchTo({
        activeConversationId: '__proto__',
        conversations: [{ id: '__proto__' }],
      });

      expect(view.signals[0].aborted).toBe(false);
    });

    it('keeps the stream for a conversation the props added, dropped, and `listConversations` then loaded', async () => {
      let resolveConversations: (value: { conversations: ChatConversation[] }) => void = () => {};
      const view = renderStreamingChat({
        conversations: [],
        adapter: {
          listConversations: () =>
            new Promise((resolve) => {
              resolveConversations = resolve;
            }),
        },
      });
      await view.send();
      await startReply(view.stream);

      view.render({ conversations: [{ id: 'c-new' }] });
      view.render({ conversations: [] });
      await act(async () => {
        resolveConversations({ conversations: [{ id: 'c-new' }] });
      });
      await view.switchTo({ activeConversationId: 'c-new', conversations: [{ id: 'c-new' }] });

      expect(view.signals[0].aborted).toBe(false);
    });

    it('does not keep a run that failed when `onError` opens its conversation', async () => {
      const listMessages = vi.fn(async () => ({ messages: [] }));
      const view = renderStreamingChat({
        controlledActiveConversation: false,
        adapter: { listMessages, reconnectToStream: vi.fn(async () => createPendingStream()) },
        onError: () => {
          void view.result.current.chat.setActiveConversation('c-new');
        },
      });
      await view.send();
      await startReply(view.stream, 'c-new');

      await act(async () => {
        await view.stream.error(new Error('Network down'));
      });

      await waitFor(() => {
        expect(listMessages).toHaveBeenCalledWith(
          expect.objectContaining({ conversationId: 'c-new' }),
        );
      });
      expect(view.adapter.reconnectToStream).not.toHaveBeenCalled();
    });

    it('does not keep a run the server cancelled when its conversation is opened', async () => {
      const listMessages = vi.fn(async () => ({ messages: [] }));
      let didSwitch = false;
      const view = renderStreamingChat({
        controlledActiveConversation: false,
        adapter: { listMessages },
        onMessagesChange: (messages) => {
          if (!didSwitch && messages.some((message) => message.status === 'cancelled')) {
            didSwitch = true;
            queueMicrotask(() => {
              void view.result.current.chat.setActiveConversation('c-new');
            });
          }
        },
      });
      await view.send();
      await startReply(view.stream, 'c-new');

      await act(async () => {
        await view.stream.enqueue({ type: 'abort', messageId: 'assistant-new' });
      });

      await waitFor(() => {
        expect(listMessages).toHaveBeenCalledWith(
          expect.objectContaining({ conversationId: 'c-new' }),
        );
      });
    });

    it('reports an aborted reply to the `onFinish` of the conversation it started in', async () => {
      const onFinishA = vi.fn();
      const onFinishB = vi.fn();
      const view = renderStreamingChat({ activeConversationId: 'c-a', onFinish: onFinishA });
      await view.send();
      await startReply(view.stream);

      await view.switchTo({ activeConversationId: 'c-b', onFinish: onFinishB });

      await waitFor(() => {
        expect(onFinishA).toHaveBeenCalledTimes(1);
      });
      expect(onFinishB).not.toHaveBeenCalled();
    });

    it('keeps the stream when `onConversationsChange` opens a conversation a realtime `conversation-added` announced', async () => {
      let onEvent: (event: ChatRealtimeEvent) => void = () => {};
      let didSwitch = false;
      const view = renderStreamingChat({
        controlledActiveConversation: false,
        adapter: {
          subscribe: ({ onEvent: handler }) => {
            onEvent = handler;
            return () => {};
          },
        },
        onConversationsChange: (conversations) => {
          if (!didSwitch && conversations.some((conversation) => conversation.id === 'c-new')) {
            didSwitch = true;
            void view.result.current.chat.setActiveConversation('c-new');
          }
        },
      });
      await view.send();
      await startReply(view.stream);

      await act(async () => {
        onEvent({ type: 'conversation-added', conversation: { id: 'c-new' } });
      });

      expect(view.result.current.chat.activeConversationId).toBe('c-new');
      expect(view.signals[0].aborted).toBe(false);
    });

    it('restores a regenerated reply in the kept conversation when the adapter rejects', async () => {
      let onEvent: (event: ChatRealtimeEvent) => void = () => {};
      let rejectRegenerate: (error: Error) => void = () => {};
      const onError = vi.fn();
      const view = renderStreamingChat({
        controlledActiveConversation: false,
        initialMessages: [
          { id: 'u1', role: 'user', parts: [{ type: 'text', text: 'Hello' }] },
          { id: 'a1', role: 'assistant', parts: [{ type: 'text', text: 'Hi' }] },
        ],
        adapter: {
          subscribe: ({ onEvent: handler }) => {
            onEvent = handler;
            return () => {};
          },
          regenerate: () =>
            new Promise((_, reject) => {
              rejectRegenerate = reject;
            }),
        },
        onError,
      });
      act(() => {
        void view.result.current.chat.regenerate('a1');
      });
      await waitFor(() => {
        expect(view.result.current.chat.isStreaming).toBe(true);
      });
      act(() => {
        onEvent({ type: 'conversation-added', conversation: { id: 'c-new' } });
      });
      await act(async () => {
        await view.result.current.chat.setActiveConversation('c-new');
      });

      await act(async () => {
        // A realtime copy of the removed reply, without a conversation, must still be moved to `c-new`.
        onEvent({
          type: 'message-added',
          message: { id: 'a1', role: 'assistant', parts: [{ type: 'text', text: 'Hi' }] },
        });
        rejectRegenerate(new Error('Unavailable'));
      });

      await waitFor(() => {
        expect(view.result.current.chat.isStreaming).toBe(false);
      });
      expect(
        view.result.current.chat.messages.map((message) => [message.id, message.conversationId]),
      ).toEqual([
        ['u1', 'c-new'],
        ['a1', 'c-new'],
      ]);
      expect(onError.mock.calls[0][0].details).toMatchObject({ conversationId: 'c-new' });
    });

    it('cancels an adopted stream before writing its assistant message when `start` reports a different conversation', async () => {
      const calls: string[] = [];
      const onFinish = vi.fn(() => {
        calls.push('onFinish');
      });
      const view = renderStreamingChat({
        conversations: [],
        onFinish,
        adapter: {
          stop: vi.fn(() => {
            calls.push('stop');
          }),
        },
      });
      const store = view.result.current.store;
      const onMessageIdsChange = vi.fn();
      const unsubscribe = store.registerStoreEffect(
        (state) => state.messageIds,
        onMessageIdsChange,
      );
      await view.send();
      await view.switchTo({
        activeConversationId: 'c-new',
        conversations: [{ id: 'c-new' }],
      });
      expect(store.state.streamingConversationId).toBe('c-new');
      expect(view.signals[0].aborted).toBe(false);
      onMessageIdsChange.mockClear();

      await expect(() =>
        act(async () =>
          view.stream.enqueue({
            type: 'start',
            messageId: 'assistant-new',
            conversationId: 'c-other',
          }),
        ),
      ).toWarnDev(
        'MUI X Chat: The stream reported conversation "c-other" after the chat switched to the added conversation "c-new".',
      );

      expect(view.stream.cancel).toHaveBeenCalledTimes(1);
      expect(view.signals[0].aborted).toBe(true);
      expect(view.adapter.stop).toHaveBeenCalledTimes(1);
      // The request ends (signal, then `stop`) before `onFinish`, as with a user stop.
      expect(calls).toEqual(['stop', 'onFinish']);
      expect(view.result.current.chat.isStreaming).toBe(false);
      expect(view.getMessages()).toEqual([
        expect.objectContaining({ role: 'user', conversationId: 'c-new', status: 'cancelled' }),
      ]);
      expect(onMessageIdsChange).not.toHaveBeenCalled();
      expect(onFinish).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          isAbort: true,
          isError: false,
          message: expect.objectContaining({ conversationId: 'c-new', status: 'cancelled' }),
        }),
      );
      unsubscribe();
    });

    it('calls `stop()` once when a store subscriber stops the cancelled adopted stream first', async () => {
      const view = renderStreamingChat({ conversations: [] });
      const store = view.result.current.store;
      await view.send();
      await view.switchTo({
        activeConversationId: 'c-new',
        conversations: [{ id: 'c-new' }],
      });
      let stopCallsAfterStop = 0;
      const unsubscribe = store.registerStoreEffect(
        (state) => state.isStreaming,
        (_, isStreaming) => {
          if (!isStreaming) {
            view.result.current.chat.stopStreaming();
            stopCallsAfterStop = vi.mocked(view.adapter.stop!).mock.calls.length;
          }
        },
      );

      await expect(() =>
        act(async () =>
          view.stream.enqueue({
            type: 'start',
            messageId: 'assistant-new',
            conversationId: 'c-other',
          }),
        ),
      ).toWarnDev(
        'MUI X Chat: The stream reported conversation "c-other" after the chat switched to the added conversation "c-new".',
      );

      expect(view.signals[0].aborted).toBe(true);
      expect(view.adapter.stop).toHaveBeenCalledTimes(1);
      // Not later: a shared adapter may already serve another request by then.
      expect(stopCallsAfterStop).toBe(1);
      unsubscribe();
    });

    it('cancels an adopted stream without a disconnect error when its reconnect reports a different conversation', async () => {
      const reconnectSignals: AbortSignal[] = [];
      const reconnectStream = createControlledStream();
      const view = renderStreamingChat({
        conversations: [],
        adapter: {
          reconnectToStream: vi.fn(async ({ signal }) => {
            reconnectSignals.push(signal);
            return reconnectStream.stream;
          }),
        },
      });
      await view.send();
      await act(async () => {
        await view.stream.enqueue({ type: 'start', messageId: 'assistant-new' });
        await view.stream.enqueue({ type: 'text-delta', id: 'text-1', delta: 'Hi' });
      });
      await view.switchTo({ activeConversationId: 'c-new', conversations: [{ id: 'c-new' }] });
      await act(async () => {
        await view.stream.close();
      });
      await waitFor(() => {
        expect(view.adapter.reconnectToStream).toHaveBeenCalledTimes(1);
      });
      expect(view.result.current.chat.error?.code).toBe('STREAM_ERROR');

      await expect(() =>
        act(async () =>
          reconnectStream.enqueue({
            type: 'start',
            messageId: 'assistant-new',
            conversationId: 'c-other',
          }),
        ),
      ).toWarnDev('MUI X Chat: The stream reported conversation "c-other"');

      await waitFor(() => {
        expect(view.result.current.chat.isStreaming).toBe(false);
      });
      expect(reconnectStream.cancel).toHaveBeenCalledTimes(1);
      expect(reconnectSignals[0].aborted).toBe(true);
      expect(view.adapter.stop).toHaveBeenCalledTimes(1);
      expect(view.result.current.chat.error).toBe(null);
      expect(view.result.current.store.state.messageErrorsById['assistant-new']).toBe(undefined);
      expect(view.getMessages()).toContainEqual(
        expect.objectContaining({
          id: 'assistant-new',
          conversationId: 'c-new',
          status: 'cancelled',
        }),
      );
    });
  });

  it('aborts a stream started without a conversation when uncontrolled messages switch to an existing conversation', async () => {
    const signals: AbortSignal[] = [];
    const conversations = [{ id: 'c-existing', title: 'Existing' }];
    const adapter = createAdapter({
      sendMessage: vi.fn(async ({ signal }) => {
        signals.push(signal);
        return createPendingStream();
      }),
      stop: vi.fn(),
    });
    const { Wrapper, setProps } = createProviderWrapper({
      adapter,
      conversations,
      activeConversationId: undefined,
    });
    const { result, rerender } = renderHook(() => useChat(), { wrapper: Wrapper });

    act(() => {
      void result.current.sendMessage({ parts: [{ type: 'text', text: 'New chat' }] });
    });

    await waitFor(() => {
      expect(result.current.isStreaming).toBe(true);
    });

    setProps({ adapter, conversations, activeConversationId: 'c-existing' });
    rerender();

    await waitFor(() => {
      expect(result.current.activeConversationId).toBe('c-existing');
    });
    expect(signals[0].aborted).toBe(true);
    expect(adapter.stop).toHaveBeenCalledTimes(1);

    await act(async () => {
      void result.current.sendMessage({ parts: [{ type: 'text', text: 'In c-existing' }] });
    });
    await waitFor(() => {
      expect(adapter.sendMessage).toHaveBeenCalledTimes(2);
    });
  });

  it('aborts a stream started without a conversation when the parent switches to an existing conversation before swapping messages', async () => {
    const signals: AbortSignal[] = [];
    const controlledStream = createControlledStream();
    const conversations = [{ id: 'c-existing', title: 'Existing' }];
    let messages: ChatMessage[] = [];
    const onMessagesChange = (next: ChatMessage[]) => {
      messages = next;
    };
    const existingMessages: ChatMessage[] = [
      { id: 'existing-1', conversationId: 'c-existing', role: 'user', parts: [] },
    ];
    const adapter = createAdapter({
      sendMessage: vi.fn(async ({ signal }) => {
        signals.push(signal);
        return controlledStream.stream;
      }),
      stop: vi.fn(),
    });
    const { Wrapper, setProps } = createProviderWrapper({
      adapter,
      conversations,
      messages,
      onMessagesChange,
      activeConversationId: undefined,
    });
    const { result, rerender } = renderHook(() => useChat(), { wrapper: Wrapper });

    act(() => {
      void result.current.sendMessage({ parts: [{ type: 'text', text: 'New chat' }] });
    });

    await waitFor(() => {
      expect(result.current.isStreaming).toBe(true);
    });

    // The id changes first while the messages still hold the new chat's run.
    setProps({
      adapter,
      conversations,
      messages,
      onMessagesChange,
      activeConversationId: 'c-existing',
    });
    rerender();

    await waitFor(() => {
      expect(result.current.activeConversationId).toBe('c-existing');
    });
    expect(signals[0].aborted).toBe(true);
    expect(adapter.stop).toHaveBeenCalledTimes(1);

    messages = existingMessages;
    setProps({
      adapter,
      conversations,
      messages: existingMessages,
      onMessagesChange,
      activeConversationId: 'c-existing',
    });
    rerender();

    expect(result.current.isStreaming).toBe(false);
    expect(result.current.messages.map((message) => message.id)).toEqual(['existing-1']);
    expect(messages.some((message) => message.role === 'assistant')).toBe(false);
  });

  it('does not leak a buffered delta of the aborted stream into the next conversation', async () => {
    const controlledStream = createControlledStream();
    const adapter = createAdapter({
      sendMessage: vi.fn(async () => controlledStream.stream),
    });
    const { Wrapper, setProps } = createProviderWrapper({
      adapter,
      activeConversationId: 'c1',
      streamFlushInterval: 1000,
    });
    const { result, rerender } = renderHook(() => useChat(), { wrapper: Wrapper });

    let sendPromise!: Promise<void>;
    act(() => {
      sendPromise = result.current.sendMessage({ parts: [{ type: 'text', text: 'In c1' }] });
    });

    await act(async () => {
      await controlledStream.enqueue({ type: 'start', messageId: 'assistant-c1' });
      await controlledStream.enqueue({ type: 'text-delta', id: 'text-1', delta: 'Partial' });
      // Let the delta reach the buffer; it stays unflushed for the 1000ms interval.
      await new Promise((resolve) => {
        setTimeout(resolve, 10);
      });
    });

    expect(result.current.messages.some((message) => message.id === 'assistant-c1')).toBe(true);

    setProps({ adapter, activeConversationId: 'c2', streamFlushInterval: 1000 });
    rerender();
    await act(async () => {
      await sendPromise;
    });

    expect(result.current.activeConversationId).toBe('c2');
    expect(result.current.isStreaming).toBe(false);
    expect(result.current.messages.filter((message) => message.conversationId === 'c1')).toEqual(
      [],
    );
  });

  it('aborts a stream started without a conversation when the parent opens an existing conversation', async () => {
    const signals: AbortSignal[] = [];
    const controlledStream = createControlledStream();
    let messages: ChatMessage[] = [];
    const onMessagesChange = (next: ChatMessage[]) => {
      messages = next;
    };
    // A stale in-flight status from an earlier run must not make the new run adopt this thread.
    const otherMessages: ChatMessage[] = [
      { id: 'other-1', conversationId: 'c-other', role: 'user', parts: [], status: 'sending' },
    ];
    const adapter = createAdapter({
      sendMessage: vi.fn(async ({ signal }) => {
        signals.push(signal);
        return controlledStream.stream;
      }),
      stop: vi.fn(),
    });
    const { Wrapper, setProps } = createProviderWrapper({
      adapter,
      messages,
      onMessagesChange,
      activeConversationId: undefined,
    });
    const { result, rerender } = renderHook(() => useChat(), { wrapper: Wrapper });

    act(() => {
      void result.current.sendMessage({ parts: [{ type: 'text', text: 'New chat' }] });
    });

    await waitFor(() => {
      expect(result.current.isStreaming).toBe(true);
    });

    messages = otherMessages;
    setProps({
      adapter,
      messages: otherMessages,
      onMessagesChange,
      activeConversationId: 'c-other',
    });
    rerender();

    await waitFor(() => {
      expect(result.current.activeConversationId).toBe('c-other');
    });
    expect(signals[0].aborted).toBe(true);
    expect(adapter.stop).toHaveBeenCalledTimes(1);
    expect(result.current.messages.some((message) => message.role === 'assistant')).toBe(false);
    expect(messages.some((message) => message.role === 'assistant')).toBe(false);
  });

  it('does not leak a buffered delta of the aborted stream into the next controlled conversation', async () => {
    const controlledStream = createControlledStream();
    let messages: ChatMessage[] = [];
    const onMessagesChange = (next: ChatMessage[]) => {
      messages = next;
    };
    const c2Messages: ChatMessage[] = [
      { id: 'c2-message', conversationId: 'c2', role: 'user', parts: [] },
    ];
    const adapter = createAdapter({
      sendMessage: vi.fn(async () => controlledStream.stream),
    });
    const { Wrapper, setProps } = createProviderWrapper({
      adapter,
      messages,
      onMessagesChange,
      activeConversationId: 'c1',
      streamFlushInterval: 1000,
    });
    const { result, rerender } = renderHook(() => useChat(), { wrapper: Wrapper });

    let sendPromise!: Promise<void>;
    act(() => {
      sendPromise = result.current.sendMessage({ parts: [{ type: 'text', text: 'In c1' }] });
    });

    await act(async () => {
      await controlledStream.enqueue({ type: 'start', messageId: 'assistant-c1' });
      await controlledStream.enqueue({ type: 'text-delta', id: 'text-1', delta: 'Partial' });
      // Let the delta reach the buffer; it stays unflushed for the 1000ms interval.
      await new Promise((resolve) => {
        setTimeout(resolve, 10);
      });
    });

    expect(messages.some((message) => message.id === 'assistant-c1')).toBe(true);

    messages = c2Messages;
    setProps({
      adapter,
      messages: c2Messages,
      onMessagesChange,
      activeConversationId: 'c2',
      streamFlushInterval: 1000,
    });
    rerender();
    await act(async () => {
      await sendPromise;
    });

    expect(result.current.activeConversationId).toBe('c2');
    expect(result.current.isStreaming).toBe(false);
    expect(result.current.messages.map((message) => message.id)).toEqual(['c2-message']);
    expect(messages.some((message) => message.id === 'assistant-c1')).toBe(false);
  });

  it('retries a user message by removing the previous assistant response and resending the original content', async () => {
    let attempt = 0;
    const adapter = createAdapter({
      sendMessage: vi.fn(async ({ message, messages }) => {
        attempt += 1;

        if (attempt === 1) {
          // eslint-disable-next-line vitest/no-conditional-expect
          expect(messages.map((currentMessage) => currentMessage.id)).toEqual([message.id]);
          return createStream([
            { type: 'start', messageId: 'assistant-1' },
            { type: 'text-delta', id: 'text-1', delta: 'First answer' },
            { type: 'finish', messageId: 'assistant-1' },
          ]);
        }

        expect(messages.map((currentMessage) => currentMessage.id)).toEqual([message.id]);
        expect(message.parts).toEqual([{ type: 'text', text: 'Retry me' }]);
        return createStream([
          { type: 'start', messageId: 'assistant-2' },
          { type: 'text-delta', id: 'text-2', delta: 'Second answer' },
          { type: 'finish', messageId: 'assistant-2' },
        ]);
      }),
    });
    const { Wrapper } = createProviderWrapper({
      adapter,
    });
    const { result } = renderHook(() => useChat(), { wrapper: Wrapper });

    await act(async () => {
      await result.current.sendMessage({
        id: 'user-1',
        conversationId: 'c1',
        parts: [{ type: 'text', text: 'Retry me' }],
      });
    });

    expect(result.current.messages.map((message) => message.id)).toEqual(['user-1', 'assistant-1']);

    await act(async () => {
      await result.current.retry('user-1');
    });

    expect(result.current.messages.map((message) => message.id)).toEqual(['user-1', 'assistant-2']);
    expect(result.current.messages[1]).toEqual({
      id: 'assistant-2',
      conversationId: 'c1',
      role: 'assistant',
      status: 'sent',
      parts: [{ type: 'text', text: 'Second answer', state: 'done' }],
      createdAt: expect.any(String),
    });
  });

  it('exposes a stable regenerate action that drives the store via createEchoAdapter', async () => {
    const adapter = createEchoAdapter({ delayMs: 0, respond: () => 'Regenerated reply' });
    const { Wrapper } = createProviderWrapper({ adapter });
    const { result } = renderHook(() => useChat(), { wrapper: Wrapper });

    const initialRegenerate = result.current.regenerate;
    expect(typeof initialRegenerate).toBe('function');

    await act(async () => {
      await result.current.sendMessage({
        id: 'user-1',
        conversationId: 'c1',
        parts: [{ type: 'text', text: 'Hello' }],
      });
    });

    const assistantId = result.current.messages[1].id;
    expect(result.current.messages.map((m) => m.role)).toEqual(['user', 'assistant']);

    await act(async () => {
      await result.current.regenerate(assistantId);
    });

    // The action reference is stable across re-renders.
    expect(result.current.regenerate).toBe(initialRegenerate);
    expect(result.current.messages.map((m) => m.role)).toEqual(['user', 'assistant']);
    expect(result.current.messages[0].id).toBe('user-1');
    // The old assistant message was replaced with a fresh reply.
    expect(result.current.messages[1].id).not.toBe(assistantId);
    expect(result.current.messages[1].parts).toEqual([
      { type: 'text', text: 'Regenerated reply', state: 'done' },
    ]);
    expect(result.current.isStreaming).toBe(false);
  });

  it('updates tool approval state locally and forwards the response to the adapter', async () => {
    const addToolApprovalResponse = vi.fn(async () => {});
    const approvalMessage: ChatMessage = {
      id: 'assistant-1',
      conversationId: 'c1',
      role: 'assistant',
      status: 'sent',
      parts: [
        {
          type: 'tool',
          toolInvocation: {
            toolCallId: 'tool-1',
            toolName: 'search',
            state: 'approval-requested',
            input: { query: 'weather' },
          },
        },
      ],
    };
    const { Wrapper } = createProviderWrapper({
      adapter: createAdapter({
        addToolApprovalResponse,
        listMessages: vi.fn(async () => ({
          messages: [approvalMessage],
          cursor: undefined,
          hasMore: false,
        })),
      }),
      initialActiveConversationId: 'c1',
    });
    const { result } = renderHook(() => useChat(), { wrapper: Wrapper });

    await waitFor(() => {
      expect(result.current.messages).toHaveLength(1);
    });

    await act(async () => {
      await result.current.addToolApprovalResponse({
        id: 'tool-1',
        approved: true,
        reason: 'Approved',
      });
    });

    expect(addToolApprovalResponse).toHaveBeenCalledWith({
      id: 'tool-1',
      approved: true,
      reason: 'Approved',
    });
    expect(result.current.messages[0]).toEqual({
      id: 'assistant-1',
      conversationId: 'c1',
      role: 'assistant',
      status: 'sent',
      parts: [
        {
          type: 'tool',
          toolInvocation: {
            toolCallId: 'tool-1',
            toolName: 'search',
            state: 'approval-responded',
            input: { query: 'weather' },
            approval: {
              approved: true,
              reason: 'Approved',
            },
          },
        },
      ],
    });
  });

  it('matches the invocation by a distinct approvalId and flips it optimistically', async () => {
    const addToolApprovalResponse = vi.fn(async () => {});
    const approvalMessage: ChatMessage = {
      id: 'assistant-1',
      conversationId: 'c1',
      role: 'assistant',
      status: 'sent',
      parts: [
        {
          type: 'tool',
          toolInvocation: {
            toolCallId: 'tool-1',
            toolName: 'search',
            state: 'approval-requested',
            input: { query: 'weather' },
            approvalId: 'approval-1',
          },
        },
      ],
    };
    const { Wrapper } = createProviderWrapper({
      adapter: createAdapter({
        addToolApprovalResponse,
        listMessages: vi.fn(async () => ({
          messages: [approvalMessage],
          cursor: undefined,
          hasMore: false,
        })),
      }),
      initialActiveConversationId: 'c1',
    });
    const { result } = renderHook(() => useChat(), { wrapper: Wrapper });

    await waitFor(() => {
      expect(result.current.messages).toHaveLength(1);
    });

    await act(async () => {
      // Respond with the distinct approvalId rather than the toolCallId.
      await result.current.addToolApprovalResponse({
        id: 'approval-1',
        approved: true,
        reason: 'Approved',
      });
    });

    expect(addToolApprovalResponse).toHaveBeenCalledWith({
      id: 'approval-1',
      approved: true,
      reason: 'Approved',
    });
    const invocation = (result.current.messages[0].parts[0] as ChatToolMessagePart).toolInvocation;
    expect(invocation.state).toBe('approval-responded');
    expect(invocation.approval).toEqual({ approved: true, reason: 'Approved' });
  });

  it('rolls back the optimistic flip when responding by approvalId and the adapter rejects', async () => {
    const onError = vi.fn();
    const approvalMessage: ChatMessage = {
      id: 'assistant-1',
      conversationId: 'c1',
      role: 'assistant',
      status: 'sent',
      parts: [
        {
          type: 'tool',
          toolInvocation: {
            toolCallId: 'tool-1',
            toolName: 'search',
            state: 'approval-requested',
            input: { query: 'weather' },
            approvalId: 'approval-1',
          },
        },
      ],
    };
    const { Wrapper } = createProviderWrapper({
      adapter: createAdapter({
        addToolApprovalResponse: vi.fn(async () => {
          throw new Error('Adapter error');
        }),
        listMessages: vi.fn(async () => ({
          messages: [approvalMessage],
          cursor: undefined,
          hasMore: false,
        })),
      }),
      initialActiveConversationId: 'c1',
      onError,
    });
    const { result } = renderHook(() => useChat(), { wrapper: Wrapper });

    await waitFor(() => {
      expect(result.current.messages).toHaveLength(1);
    });

    await act(async () => {
      await result.current.addToolApprovalResponse({
        id: 'approval-1',
        approved: true,
        reason: 'Approved',
      });
    });

    expect(result.current.error).toEqual(
      expect.objectContaining({
        code: 'SEND_ERROR',
        message: 'Adapter error',
      }),
    );
    expect(onError).toHaveBeenCalled();
    // The optimistic flip is rolled back to the original approval-requested state.
    const invocation = (result.current.messages[0].parts[0] as ChatToolMessagePart).toolInvocation;
    expect(invocation.state).toBe('approval-requested');
    expect(invocation.approval).toBeUndefined();
  });

  it('completes the tool approval flow from request to approved output', async () => {
    const controlledStream = createControlledStream();
    const addToolApprovalResponse = vi.fn(async () => {});
    const adapter = createAdapter({
      sendMessage: vi.fn(async () => controlledStream.stream),
      addToolApprovalResponse,
    });
    const { Wrapper } = createProviderWrapper({
      adapter,
    });
    const { result } = renderHook(() => useChat(), { wrapper: Wrapper });

    let sendPromise!: Promise<void>;

    act(() => {
      sendPromise = result.current.sendMessage({
        conversationId: 'c1',
        parts: [{ type: 'text', text: 'Search weather' }],
      });
    });

    await waitFor(() => {
      expect(adapter.sendMessage).toHaveBeenCalledTimes(1);
    });

    await act(async () => {
      await controlledStream.enqueue({ type: 'start', messageId: 'assistant-1' });
      await controlledStream.enqueue({
        type: 'tool-approval-request',
        toolCallId: 'tool-1',
        toolName: 'search',
        input: { query: 'weather' },
      });
    });

    await waitFor(() => {
      expect(result.current.messages).toHaveLength(2);
      expect(result.current.messages[1]).toEqual(
        expect.objectContaining({
          id: 'assistant-1',
          conversationId: 'c1',
          role: 'assistant',
          parts: [
            {
              type: 'tool',
              toolInvocation: {
                toolCallId: 'tool-1',
                toolName: 'search',
                input: { query: 'weather' },
                state: 'approval-requested',
              },
            },
          ],
        }),
      );
    });

    await act(async () => {
      await result.current.addToolApprovalResponse({
        id: 'tool-1',
        approved: true,
        reason: 'Approved',
      });
    });

    expect(addToolApprovalResponse).toHaveBeenCalledWith({
      id: 'tool-1',
      approved: true,
      reason: 'Approved',
    });

    expect(result.current.messages[1]).toEqual(
      expect.objectContaining({
        id: 'assistant-1',
        parts: [
          {
            type: 'tool',
            toolInvocation: {
              toolCallId: 'tool-1',
              toolName: 'search',
              input: { query: 'weather' },
              state: 'approval-responded',
              approval: {
                approved: true,
                reason: 'Approved',
              },
            },
          },
        ],
      }),
    );

    await act(async () => {
      await controlledStream.enqueue({
        type: 'tool-output-available',
        toolCallId: 'tool-1',
        output: { results: ['sunny'] },
      });
      await controlledStream.enqueue({
        type: 'finish',
        messageId: 'assistant-1',
        finishReason: 'stop',
      });
      await controlledStream.close();
      await sendPromise;
    });

    expect(result.current.messages).toEqual([
      expect.objectContaining({
        conversationId: 'c1',
        role: 'user',
        status: 'sent',
        parts: [{ type: 'text', text: 'Search weather' }],
      }),
      {
        id: 'assistant-1',
        conversationId: 'c1',
        role: 'assistant',
        status: 'sent',
        parts: [
          {
            type: 'tool',
            toolInvocation: {
              toolCallId: 'tool-1',
              toolName: 'search',
              input: { query: 'weather' },
              output: { results: ['sunny'] },
              preliminary: undefined,
              state: 'output-available',
              approval: {
                approved: true,
                reason: 'Approved',
              },
            },
          },
        ],
        createdAt: expect.any(String),
      },
    ]);
  });

  it('completes the tool approval flow from request to denied output', async () => {
    const controlledStream = createControlledStream();
    const addToolApprovalResponse = vi.fn(async () => {});
    const adapter = createAdapter({
      sendMessage: vi.fn(async () => controlledStream.stream),
      addToolApprovalResponse,
    });
    const { Wrapper } = createProviderWrapper({
      adapter,
    });
    const { result } = renderHook(() => useChat(), { wrapper: Wrapper });

    let sendPromise!: Promise<void>;

    act(() => {
      sendPromise = result.current.sendMessage({
        conversationId: 'c1',
        parts: [{ type: 'text', text: 'Run search' }],
      });
    });

    await waitFor(() => {
      expect(adapter.sendMessage).toHaveBeenCalledTimes(1);
    });

    await act(async () => {
      await controlledStream.enqueue({ type: 'start', messageId: 'assistant-1' });
      await controlledStream.enqueue({
        type: 'tool-approval-request',
        toolCallId: 'tool-1',
        toolName: 'search',
        input: { query: 'weather' },
      });
    });

    await waitFor(() => {
      expect(result.current.messages[1]).toEqual(
        expect.objectContaining({
          id: 'assistant-1',
          parts: [
            {
              type: 'tool',
              toolInvocation: {
                toolCallId: 'tool-1',
                toolName: 'search',
                input: { query: 'weather' },
                state: 'approval-requested',
              },
            },
          ],
        }),
      );
    });

    await act(async () => {
      await result.current.addToolApprovalResponse({
        id: 'tool-1',
        approved: false,
        reason: 'User denied',
      });
    });

    expect(addToolApprovalResponse).toHaveBeenCalledWith({
      id: 'tool-1',
      approved: false,
      reason: 'User denied',
    });

    expect(result.current.messages[1]).toEqual(
      expect.objectContaining({
        id: 'assistant-1',
        parts: [
          {
            type: 'tool',
            toolInvocation: {
              toolCallId: 'tool-1',
              toolName: 'search',
              input: { query: 'weather' },
              state: 'approval-responded',
              approval: {
                approved: false,
                reason: 'User denied',
              },
            },
          },
        ],
      }),
    );

    await act(async () => {
      await controlledStream.enqueue({
        type: 'tool-output-denied',
        toolCallId: 'tool-1',
        reason: 'Needs approval',
      });
      await controlledStream.enqueue({
        type: 'finish',
        messageId: 'assistant-1',
        finishReason: 'stop',
      });
      await controlledStream.close();
      await sendPromise;
    });

    expect(result.current.messages).toEqual([
      expect.objectContaining({
        conversationId: 'c1',
        role: 'user',
        status: 'sent',
        parts: [{ type: 'text', text: 'Run search' }],
      }),
      {
        id: 'assistant-1',
        conversationId: 'c1',
        role: 'assistant',
        status: 'sent',
        parts: [
          {
            type: 'tool',
            toolInvocation: {
              toolCallId: 'tool-1',
              toolName: 'search',
              input: { query: 'weather' },
              state: 'output-denied',
              approval: {
                approved: false,
                reason: 'Needs approval',
              },
            },
          },
        ],
        createdAt: expect.any(String),
      },
    ]);
  });

  it('surfaces send errors through state and onError', async () => {
    const onError = vi.fn();
    const adapter = createAdapter({
      sendMessage: vi.fn(async () => {
        throw new Error('Network down');
      }),
    });
    const { Wrapper } = createProviderWrapper({
      adapter,
      onError,
    });
    const { result } = renderHook(() => useChat(), { wrapper: Wrapper });

    await act(async () => {
      await result.current.sendMessage({
        id: 'user-1',
        conversationId: 'c1',
        parts: [{ type: 'text', text: 'Hello' }],
      });
    });

    expect(result.current.messages[0]).toEqual(
      expect.objectContaining({
        id: 'user-1',
        status: 'error',
      }),
    );
    expect(result.current.error).toEqual({
      code: 'SEND_ERROR',
      message: 'Network down',
      source: 'send',
      recoverable: true,
      retryable: true,
      details: {
        messageId: 'user-1',
        conversationId: 'c1',
      },
    });
    expect(onError).toHaveBeenCalledWith(result.current.error);
  });

  it('sets HISTORY_ERROR when loadMoreHistory fails', async () => {
    const onError = vi.fn();
    const adapter = createAdapter({
      listMessages: vi.fn(async ({ cursor }) => {
        if (cursor == null) {
          return {
            messages: [
              {
                id: 'm1',
                conversationId: 'c1',
                role: 'assistant' as const,
                status: 'sent' as const,
                parts: [{ type: 'text' as const, text: 'First' }],
              },
            ],
            cursor: 'cursor-1',
            hasMore: true,
          };
        }

        throw new Error('History fetch failed');
      }),
    });
    const { Wrapper } = createProviderWrapper({
      adapter,
      initialActiveConversationId: 'c1',
      onError,
    });
    const { result } = renderHook(() => useChat(), { wrapper: Wrapper });

    await waitFor(() => {
      expect(result.current.messages).toHaveLength(1);
      expect(result.current.hasMoreHistory).toBe(true);
    });

    await act(async () => {
      await result.current.loadMoreHistory();
    });

    expect(result.current.error).toEqual(
      expect.objectContaining({
        code: 'HISTORY_ERROR',
        message: 'History fetch failed',
      }),
    );
    expect(onError).toHaveBeenCalled();
  });

  it('setActiveConversation with undefined clears messages', async () => {
    const adapter = createAdapter({
      listMessages: vi.fn(async () => ({
        messages: [
          {
            id: 'm1',
            conversationId: 'c1',
            role: 'assistant' as const,
            status: 'sent' as const,
            parts: [{ type: 'text' as const, text: 'Thread' }],
          },
        ],
        cursor: undefined,
        hasMore: false,
      })),
    });
    const { Wrapper } = createProviderWrapper({
      adapter,
      initialActiveConversationId: 'c1',
    });
    const { result } = renderHook(() => useChat(), { wrapper: Wrapper });

    await waitFor(() => {
      expect(result.current.messages).toHaveLength(1);
    });

    await act(async () => {
      await result.current.setActiveConversation(undefined);
    });

    expect(result.current.activeConversationId).toBeUndefined();
    expect(result.current.messages).toEqual([]);
  });

  it('addToolApprovalResponse does a silent no-op when no matching message is found', async () => {
    const addToolApprovalResponse = vi.fn(async () => {});
    const { Wrapper } = createProviderWrapper({
      adapter: createAdapter({
        addToolApprovalResponse,
      }),
    });
    const { result } = renderHook(() => useChat(), { wrapper: Wrapper });

    await act(async () => {
      await result.current.addToolApprovalResponse({
        id: 'nonexistent-tool',
        approved: true,
        reason: 'Approved',
      });
    });

    expect(addToolApprovalResponse).toHaveBeenCalledWith({
      id: 'nonexistent-tool',
      approved: true,
      reason: 'Approved',
    });
    expect(result.current.error).toBeNull();
  });

  it('addToolApprovalResponse sets SEND_ERROR when adapter rejects', async () => {
    const onError = vi.fn();
    const approvalMessage: ChatMessage = {
      id: 'assistant-1',
      conversationId: 'c1',
      role: 'assistant',
      status: 'sent',
      parts: [
        {
          type: 'tool',
          toolInvocation: {
            toolCallId: 'tool-1',
            toolName: 'search',
            state: 'approval-requested',
            input: { query: 'weather' },
          },
        },
      ],
    };
    const { Wrapper } = createProviderWrapper({
      adapter: createAdapter({
        addToolApprovalResponse: vi.fn(async () => {
          throw new Error('Adapter error');
        }),
        listMessages: vi.fn(async () => ({
          messages: [approvalMessage],
          cursor: undefined,
          hasMore: false,
        })),
      }),
      initialActiveConversationId: 'c1',
      onError,
    });
    const { result } = renderHook(() => useChat(), { wrapper: Wrapper });

    await waitFor(() => {
      expect(result.current.messages).toHaveLength(1);
    });

    await act(async () => {
      await result.current.addToolApprovalResponse({
        id: 'tool-1',
        approved: true,
        reason: 'Approved',
      });
    });

    expect(result.current.error).toEqual(
      expect.objectContaining({
        code: 'SEND_ERROR',
        message: 'Adapter error',
      }),
    );
    expect(onError).toHaveBeenCalled();
  });

  it('retry is a no-op for a non-existent messageId', async () => {
    const adapter = createAdapter({
      sendMessage: vi.fn(async () =>
        createStream([
          { type: 'start', messageId: 'a1' },
          { type: 'finish', messageId: 'a1' },
        ]),
      ),
    });
    const { Wrapper } = createProviderWrapper({ adapter });
    const { result } = renderHook(() => useChat(), { wrapper: Wrapper });

    await act(async () => {
      await result.current.sendMessage({
        id: 'u1',
        conversationId: 'c1',
        parts: [{ type: 'text', text: 'Hello' }],
      });
    });

    const messagesBefore = result.current.messages.map((m) => m.id);
    const callCountBefore = (adapter.sendMessage as ReturnType<typeof vi.fn>).mock.calls.length;

    await act(async () => {
      await result.current.retry('nonexistent');
    });

    expect(result.current.messages.map((m) => m.id)).toEqual(messagesBefore);
    expect((adapter.sendMessage as ReturnType<typeof vi.fn>).mock.calls.length).toBe(
      callCountBefore,
    );
  });

  it('listConversations rejection sets HISTORY_ERROR on mount', async () => {
    const onError = vi.fn();
    const adapter = createAdapter({
      listConversations: vi.fn(async () => {
        throw new Error('Conversation load failed');
      }),
    });
    const { Wrapper } = createProviderWrapper({
      adapter,
      onError,
    });
    const { result } = renderHook(() => useChat(), { wrapper: Wrapper });

    await waitFor(() => {
      expect(result.current.error).toEqual(
        expect.objectContaining({
          code: 'HISTORY_ERROR',
          message: 'Conversation load failed',
        }),
      );
    });

    expect(onError).toHaveBeenCalled();
  });

  it('subscribe rejection sets REALTIME_ERROR', async () => {
    const onError = vi.fn();
    const adapter = createAdapter({
      subscribe: vi.fn(async () => {
        throw new Error('Subscribe failed');
      }),
    });
    const { Wrapper } = createProviderWrapper({
      adapter,
      onError,
    });
    const { result } = renderHook(() => useChat(), { wrapper: Wrapper });

    await waitFor(() => {
      expect(result.current.error).toEqual(
        expect.objectContaining({
          code: 'REALTIME_ERROR',
          message: 'Subscribe failed',
        }),
      );
    });

    expect(onError).toHaveBeenCalled();
  });

  it('setError(null) clears the error', async () => {
    const adapter = createAdapter({
      sendMessage: vi.fn(async () => {
        throw new Error('Send failed');
      }),
    });
    const { Wrapper } = createProviderWrapper({ adapter });
    const { result } = renderHook(() => useChat(), { wrapper: Wrapper });

    await act(async () => {
      await result.current.sendMessage({
        conversationId: 'c1',
        parts: [{ type: 'text', text: 'Hello' }],
      });
    });

    expect(result.current.error).not.toBeNull();

    act(() => {
      result.current.setError(null);
    });

    expect(result.current.error).toBeNull();
  });

  it('setError with a ChatError sets the error and calls onError', async () => {
    const onError = vi.fn();
    const { Wrapper } = createProviderWrapper({
      adapter: createAdapter(),
      onError,
    });
    const { result } = renderHook(() => useChat(), { wrapper: Wrapper });

    act(() => {
      result.current.setError({
        code: 'STREAM_ERROR',
        message: 'Custom error',
        source: 'stream',
        recoverable: true,
      });
    });

    expect(result.current.error).toEqual({
      code: 'STREAM_ERROR',
      message: 'Custom error',
      source: 'stream',
      recoverable: true,
    });
    expect(onError).toHaveBeenCalledWith(result.current.error);
  });

  it('typing realtime events update useChatStatus.typingUserIds for the active conversation', async () => {
    let onEvent: ((event: any) => void) | undefined;
    const adapter = createAdapter({
      listConversations: vi.fn(async () => ({ conversations: [] })),
      subscribe: vi.fn(({ onEvent: handler }) => {
        onEvent = handler;
        return () => {};
      }),
    });
    const { Wrapper } = createProviderWrapper({
      adapter,
      initialActiveConversationId: 'c1',
    });
    const { result } = renderHook(() => ({ chat: useChat(), status: useChatStatus() }), {
      wrapper: Wrapper,
    });

    await waitFor(() => {
      expect(adapter.subscribe).toHaveBeenCalledTimes(1);
    });

    expect(result.current.status.typingUserIds).toEqual([]);

    // u1 starts typing in the active conversation
    act(() => {
      onEvent?.({ type: 'typing', conversationId: 'c1', userId: 'u1', isTyping: true });
    });

    expect(result.current.status.typingUserIds).toEqual(['u1']);

    // u2 also starts typing
    act(() => {
      onEvent?.({ type: 'typing', conversationId: 'c1', userId: 'u2', isTyping: true });
    });

    expect(result.current.status.typingUserIds).toEqual(['u1', 'u2']);

    // Typing in a different conversation does not appear in the active conversation
    act(() => {
      onEvent?.({ type: 'typing', conversationId: 'c2', userId: 'u3', isTyping: true });
    });

    expect(result.current.status.typingUserIds).toEqual(['u1', 'u2']);

    // u1 stops typing
    act(() => {
      onEvent?.({ type: 'typing', conversationId: 'c1', userId: 'u1', isTyping: false });
    });

    expect(result.current.status.typingUserIds).toEqual(['u2']);
  });

  describe('switching conversations through the store in `onActiveConversationChange`', () => {
    const original: ChatMessage = { id: 'm1', conversationId: 'c1', role: 'user', parts: [] };
    const held = { ...original, id: 'm2', conversationId: 'c2' };

    function renderWithHeldMessage() {
      let onEvent: ChatSubscribeInput['onEvent'] = () => {};
      const adapter = createAdapter({
        subscribe({ onEvent: handler }) {
          onEvent = handler;
          return () => {};
        },
      });
      const onActiveConversationChange = vi.fn();
      const { Wrapper } = createProviderWrapper({
        adapter,
        initialActiveConversationId: 'c1',
        initialMessages: [original],
        onActiveConversationChange,
      });
      const { result } = renderHook(() => ({ chat: useChat(), store: useChatStore() }), {
        wrapper: Wrapper,
      });
      act(() => onEvent({ type: 'message-added', message: held }));
      return { result, onEvent, onActiveConversationChange };
    }

    it('preserves the thread after a veto and handles the next switch', async () => {
      const { result, onActiveConversationChange } = renderWithHeldMessage();
      const { chat, store } = result.current;
      onActiveConversationChange.mockImplementationOnce(() => store.setActiveConversation('c1'));
      await act(() => chat.setActiveConversation('c2'));
      const afterVeto = result.current.chat.messages;

      act(() => store.setActiveConversation('c2'));
      expect(result.current.chat.messages).toEqual([held]);
      expect(afterVeto).toEqual([original]);
    });

    it('replays held messages when a removal listener opens another conversation', () => {
      const { result, onEvent, onActiveConversationChange } = renderWithHeldMessage();
      onActiveConversationChange.mockImplementationOnce(() => {
        result.current.store.setActiveConversation('c2');
      });
      act(() => onEvent({ type: 'conversation-removed', conversationId: 'c1' }));

      expect(result.current.chat.activeConversationId).toBe('c2');
      expect(result.current.chat.messages).toEqual([held]);
    });
  });

  it('replays realtime messages for another conversation when it opens, until the adapter changes', async () => {
    const onEventByAdapter: Array<ChatSubscribeInput['onEvent']> = [];
    function createSubscribingAdapter() {
      return createAdapter({
        subscribe({ onEvent }) {
          onEventByAdapter.push(onEvent);
          return () => {};
        },
      });
    }
    const message = (id: string): ChatMessage => ({
      id,
      role: 'user',
      conversationId: 'c2',
      parts: [{ type: 'text', text: id }],
    });
    const firstAdapter = createSubscribingAdapter();
    const { Wrapper, setProps } = createProviderWrapper({
      adapter: firstAdapter,
      initialActiveConversationId: 'c1',
    });
    const { result, rerender } = renderHook(() => useChat(), { wrapper: Wrapper });
    await waitFor(() => expect(onEventByAdapter).toHaveLength(1));

    act(() => onEventByAdapter[0]({ type: 'message-added', message: message('m1') }));
    expect(result.current.messages).toEqual([]);

    await act(() => result.current.setActiveConversation('c2'));
    expect(result.current.messages.map((item) => item.id)).toEqual(['m1']);

    await act(() => result.current.setActiveConversation('c1'));
    act(() => onEventByAdapter[0]({ type: 'message-added', message: message('m2') }));
    setProps({ adapter: createSubscribingAdapter(), initialActiveConversationId: 'c1' });
    rerender();
    await waitFor(() => expect(onEventByAdapter).toHaveLength(2));

    await act(() => result.current.setActiveConversation('c2'));
    expect(result.current.messages).toEqual([]);
  });

  it('does not replay a late message from a replaced adapter when its conversation opens', async () => {
    const onEventByAdapter: Array<ChatSubscribeInput['onEvent']> = [];
    const firstAdapter = createAdapter({
      subscribe({ onEvent }) {
        onEventByAdapter.push(onEvent);
        return new Promise(() => {});
      },
    });
    const { Wrapper, setProps } = createProviderWrapper({
      adapter: firstAdapter,
      initialActiveConversationId: 'c1',
    });
    const { result, rerender } = renderHook(() => useChat(), { wrapper: Wrapper });
    await waitFor(() => expect(onEventByAdapter).toHaveLength(1));

    setProps({ adapter: createAdapter(), initialActiveConversationId: 'c1' });
    rerender();
    act(() =>
      onEventByAdapter[0]({
        type: 'message-added',
        message: { id: 'm1', role: 'user', conversationId: 'c2', parts: [] },
      }),
    );

    await act(() => result.current.setActiveConversation('c2'));
    expect(result.current.messages).toEqual([]);
  });

  it("does not replay a replaced adapter's messages into a conversation opened in the same commit", async () => {
    const onEventByAdapter: Array<ChatSubscribeInput['onEvent']> = [];
    const firstAdapter = createAdapter({
      subscribe({ onEvent }) {
        onEventByAdapter.push(onEvent);
        return () => {};
      },
    });
    const { Wrapper, setProps } = createProviderWrapper({
      adapter: firstAdapter,
      initialActiveConversationId: 'c1',
    });
    const { result, rerender } = renderHook(
      ({ open }: { open: boolean }) => {
        const chat = useChat();
        React.useLayoutEffect(() => {
          if (open && chat.activeConversationId === 'c1') {
            // The replaced subscription is still live until the passive cleanup.
            onEventByAdapter[0]({
              type: 'message-added',
              message: { id: 'm2', role: 'user', conversationId: 'c2', parts: [] },
            });
            void chat.setActiveConversation('c2');
          }
        }, [chat, open]);
        return chat;
      },
      { wrapper: Wrapper, initialProps: { open: false } },
    );
    await waitFor(() => expect(onEventByAdapter).toHaveLength(1));

    act(() =>
      onEventByAdapter[0]({
        type: 'message-added',
        message: { id: 'm1', role: 'user', conversationId: 'c2', parts: [] },
      }),
    );
    setProps({ adapter: createAdapter(), initialActiveConversationId: 'c1' });
    rerender({ open: true });

    await waitFor(() => expect(result.current.activeConversationId).toBe('c2'));
    expect(result.current.messages).toEqual([]);
  });

  describe.skipIf(!('Activity' in React))('reconnecting to the same adapter', () => {
    function renderReconnectingChat(listMessages?: ChatAdapter['listMessages']) {
      const handlers: Array<ChatSubscribeInput['onEvent']> = [];
      const adapter = createAdapter({
        listMessages,
        subscribe({ onEvent }) {
          handlers.push(onEvent);
          return new Promise(() => {});
        },
      });
      let setHidden: (hidden: boolean) => void = () => {};
      function Wrapper({ children }: React.PropsWithChildren) {
        const [hidden, setHiddenState] = React.useState(false);
        setHidden = setHiddenState;
        return (
          <React.Activity mode={hidden ? 'hidden' : 'visible'}>
            <ChatProvider adapter={adapter} initialActiveConversationId="c1">
              {children}
            </ChatProvider>
          </React.Activity>
        );
      }
      const { result } = renderHook(() => useChat(), { wrapper: Wrapper });
      return {
        result,
        handlers,
        setHidden: (hidden: boolean) => act(async () => setHidden(hidden)),
        reconnect() {
          act(() => setHidden(true));
          act(() => setHidden(false));
        },
      };
    }

    const message: ChatMessage = { id: 'm1', role: 'user', conversationId: 'c2', parts: [] };

    it('keeps held messages', async () => {
      const { result, handlers, reconnect } = renderReconnectingChat();
      act(() => handlers[0]({ type: 'message-added', message }));
      reconnect();
      await waitFor(() => expect(handlers).toHaveLength(2));

      await act(() => result.current.setActiveConversation('c2'));
      expect(result.current.messages.map((item) => item.id)).toEqual(['m1']);
    });

    it('keeps a thread opened while hidden', async () => {
      const { result, handlers, setHidden: hide } = renderReconnectingChat();
      act(() => handlers[0]({ type: 'message-added', message }));
      await hide(true);
      await act(() => result.current.setActiveConversation('c2'));
      await hide(false);

      await waitFor(() => expect(result.current.activeConversationId).toBe('c2'));
      expect(result.current.messages.map((item) => item.id)).toEqual(['m1']);
    });

    it('loads a conversation opened while hidden once', async () => {
      const listMessages = vi.fn(async () => ({ messages: [] }));
      const { result, setHidden: hide } = renderReconnectingChat(listMessages);
      await waitFor(() => expect(listMessages).toHaveBeenCalledTimes(1));
      await hide(true);
      await act(() => result.current.setActiveConversation('c2'));
      listMessages.mockClear();
      await hide(false);

      // The reveal reloads the open conversation; the navigation is not handled again.
      expect(listMessages).toHaveBeenCalledTimes(1);
    });

    it('ignores late events from a retired subscription', async () => {
      const { result, handlers, reconnect } = renderReconnectingChat(async () => ({
        messages: [],
      }));
      reconnect();
      await waitFor(() => expect(handlers).toHaveLength(2));
      act(() => {
        handlers[1]({ type: 'message-added', message });
        handlers[1]({ type: 'message-removed', messageId: 'm1', conversationId: 'c2' });
        handlers[0]({ type: 'message-added', message });
      });

      await act(() => result.current.setActiveConversation('c2'));
      expect(result.current.messages).toEqual([]);
    });
  });

  it('keeps held messages when an adapter change is never committed', async () => {
    const onEventByAdapter: Array<ChatSubscribeInput['onEvent']> = [];
    const firstAdapter = createAdapter({
      subscribe({ onEvent }) {
        onEventByAdapter.push(onEvent);
        return () => {};
      },
    });
    const secondAdapter = createAdapter();
    let setProps: (props: { adapter: ChatAdapter }) => void = () => {};
    function SuspendWith({ adapter }: { adapter: ChatAdapter }) {
      if (adapter === secondAdapter) {
        throw new Promise(() => {});
      }
      return null;
    }
    function Wrapper({ children }: React.PropsWithChildren) {
      const [{ adapter }, setPropsState] = React.useState({ adapter: firstAdapter });
      setProps = setPropsState;
      return (
        <React.Suspense fallback={null}>
          <ChatProvider adapter={adapter} initialActiveConversationId="c1">
            <SuspendWith adapter={adapter} />
            {children}
          </ChatProvider>
        </React.Suspense>
      );
    }
    const { result } = renderHook(() => useChat(), { wrapper: Wrapper });
    await waitFor(() => expect(onEventByAdapter).toHaveLength(1));

    act(() =>
      onEventByAdapter[0]({
        type: 'message-added',
        message: { id: 'm1', role: 'user', conversationId: 'c2', parts: [] },
      }),
    );
    // The transition suspends, so the first adapter stays committed; then the provider re-renders with it.
    act(() => React.startTransition(() => setProps({ adapter: secondAdapter })));
    act(() => setProps({ adapter: firstAdapter }));

    await act(() => result.current.setActiveConversation('c2'));
    expect(result.current.messages.map((message) => message.id)).toEqual(['m1']);
    expect(onEventByAdapter).toHaveLength(1);
  });
});
