import { describe, expect, it, vi } from 'vitest';
import { ChatStore } from '../../store/ChatStore';
import { createConversationActions } from './conversationActions';
import type { ChatAdapter, ChatListMessagesResult } from '../../adapters';
import type { ChatMessage } from '../../types/chat-entities';

function createAdapter(overrides: Partial<ChatAdapter> = {}): ChatAdapter {
  return {
    sendMessage: vi.fn().mockResolvedValue(
      new ReadableStream({
        start(controller) {
          controller.close();
        },
      }),
    ),
    ...overrides,
  };
}

const userMessage: ChatMessage = {
  id: 'm1',
  role: 'user',
  parts: [{ type: 'text', text: 'Hello' }],
};

function createDeferred<Value = any>() {
  let resolve!: (value: Value) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<Value>((res, rej) => {
    resolve = res;
    reject = rej;
  });

  return { promise, resolve, reject };
}

describe('createConversationActions', () => {
  describe('loadConversationMessages', () => {
    it('resets messages and returns early when conversationId is undefined and resetWhenUndefined=true', async () => {
      const store = new ChatStore({ initialMessages: [userMessage] });
      const { loadConversationMessages } = createConversationActions({
        store,
        runtimeRef: { current: { adapter: createAdapter() } },
        setRuntimeError: vi.fn(),
        stopStreaming: vi.fn(),
        keepStreamOnSwitch: () => false,
        conversationNavigationRequestIdRef: { current: null },
        conversationLoadRequestIdRef: { current: 0 },
        historyLoadRequestIdRef: { current: 0 },
        realtimeMessageBufferRef: { current: null },
      });

      await loadConversationMessages(undefined);

      expect(store.state.messageIds).toEqual([]);
    });

    it('does not reset messages when conversationId is undefined and resetWhenUndefined=false', async () => {
      const store = new ChatStore({ initialMessages: [userMessage] });
      const { loadConversationMessages } = createConversationActions({
        store,
        runtimeRef: { current: { adapter: createAdapter() } },
        setRuntimeError: vi.fn(),
        stopStreaming: vi.fn(),
        keepStreamOnSwitch: () => false,
        conversationNavigationRequestIdRef: { current: null },
        conversationLoadRequestIdRef: { current: 0 },
        historyLoadRequestIdRef: { current: 0 },
        realtimeMessageBufferRef: { current: null },
      });

      await loadConversationMessages(undefined, { resetWhenUndefined: false });

      expect(store.state.messageIds).toEqual(['m1']);
    });

    it('returns early when adapter has no listMessages', async () => {
      const store = new ChatStore();
      store.setActiveConversation('c1');
      const adapter = createAdapter();
      // listMessages is optional - make sure it's absent
      delete (adapter as any).listMessages;

      const { loadConversationMessages } = createConversationActions({
        store,
        runtimeRef: { current: { adapter } },
        setRuntimeError: vi.fn(),
        stopStreaming: vi.fn(),
        keepStreamOnSwitch: () => false,
        conversationNavigationRequestIdRef: { current: null },
        conversationLoadRequestIdRef: { current: 0 },
        historyLoadRequestIdRef: { current: 0 },
        realtimeMessageBufferRef: { current: null },
      });

      // Should not throw and should not add messages
      await loadConversationMessages('c1');
      expect(store.state.messageIds).toEqual([]);
    });

    it('clears stale messages when switching to a conversation without listMessages support', async () => {
      const store = new ChatStore({ initialMessages: [userMessage] });
      store.setActiveConversation('c2');
      const adapter = createAdapter();
      delete (adapter as any).listMessages;

      const { loadConversationMessages } = createConversationActions({
        store,
        runtimeRef: { current: { adapter } },
        setRuntimeError: vi.fn(),
        stopStreaming: vi.fn(),
        keepStreamOnSwitch: () => false,
        conversationNavigationRequestIdRef: { current: null },
        conversationLoadRequestIdRef: { current: 0 },
        historyLoadRequestIdRef: { current: 0 },
        realtimeMessageBufferRef: { current: null },
      });

      await loadConversationMessages('c2');

      expect(store.state.messageIds).toEqual([]);
    });

    it('keeps initial messages on initial load when listMessages is unavailable', async () => {
      const store = new ChatStore({ initialMessages: [userMessage] });
      store.setActiveConversation('c1');
      const adapter = createAdapter();
      delete (adapter as any).listMessages;

      const { loadConversationMessages } = createConversationActions({
        store,
        runtimeRef: { current: { adapter } },
        setRuntimeError: vi.fn(),
        stopStreaming: vi.fn(),
        keepStreamOnSwitch: () => false,
        conversationNavigationRequestIdRef: { current: null },
        conversationLoadRequestIdRef: { current: 0 },
        historyLoadRequestIdRef: { current: 0 },
        realtimeMessageBufferRef: { current: null },
      });

      await loadConversationMessages('c1', { resetWhenUndefined: false });

      expect(store.state.messageIds).toEqual(['m1']);
    });

    it('calls adapter.listMessages and populates store on success', async () => {
      const store = new ChatStore();
      store.setActiveConversation('c1');

      const messages: ChatMessage[] = [{ id: 'm1', role: 'user', parts: [] }];
      const adapter = createAdapter({
        listMessages: vi.fn().mockResolvedValue({
          messages,
          cursor: 'cursor-abc',
          hasMore: true,
        }),
      });

      const { loadConversationMessages } = createConversationActions({
        store,
        runtimeRef: { current: { adapter } },
        setRuntimeError: vi.fn(),
        stopStreaming: vi.fn(),
        keepStreamOnSwitch: () => false,
        conversationNavigationRequestIdRef: { current: null },
        conversationLoadRequestIdRef: { current: 0 },
        historyLoadRequestIdRef: { current: 0 },
        realtimeMessageBufferRef: { current: null },
      });

      await loadConversationMessages('c1');

      expect(store.state.messageIds).toEqual(['m1']);
      expect(store.state.historyCursor).toBe('cursor-abc');
      expect(store.state.hasMoreHistory).toBe(true);
      expect(store.state.error).toBeNull();
    });

    it('clears stale message and history state while loading a new conversation', async () => {
      const store = new ChatStore({
        initialMessages: [{ id: 'old', role: 'user', parts: [] }],
      });
      store.setActiveConversation('c2');
      store.setHistoryState({
        cursor: 'old-cursor',
        hasMore: true,
      });

      let resolveFetch!: (value: any) => void;
      const adapter = createAdapter({
        listMessages: vi.fn().mockReturnValue(
          new Promise((resolve) => {
            resolveFetch = resolve;
          }),
        ),
      });

      const { loadConversationMessages } = createConversationActions({
        store,
        runtimeRef: { current: { adapter } },
        setRuntimeError: vi.fn(),
        stopStreaming: vi.fn(),
        keepStreamOnSwitch: () => false,
        conversationNavigationRequestIdRef: { current: null },
        conversationLoadRequestIdRef: { current: 0 },
        historyLoadRequestIdRef: { current: 0 },
        realtimeMessageBufferRef: { current: null },
      });

      const promise = loadConversationMessages('c2');

      expect(store.state.messageIds).toEqual([]);
      expect(store.state.historyCursor).toBeUndefined();
      expect(store.state.hasMoreHistory).toBe(false);

      resolveFetch({
        messages: [{ id: 'new', role: 'assistant', parts: [] }],
        cursor: 'new-cursor',
        hasMore: true,
      });
      await promise;

      expect(store.state.messageIds).toEqual(['new']);
      expect(store.state.historyCursor).toBe('new-cursor');
      expect(store.state.hasMoreHistory).toBe(true);
    });

    it('ignores stale response when requestId has changed during fetch', async () => {
      const store = new ChatStore();
      store.setActiveConversation('c1');

      const conversationLoadRequestIdRef = { current: 0 };
      let resolveFetch!: (value: any) => void;

      const adapter = createAdapter({
        listMessages: vi.fn().mockReturnValue(
          new Promise((resolve) => {
            resolveFetch = resolve;
          }),
        ),
      });

      const { loadConversationMessages } = createConversationActions({
        store,
        runtimeRef: { current: { adapter } },
        setRuntimeError: vi.fn(),
        stopStreaming: vi.fn(),
        keepStreamOnSwitch: () => false,
        conversationNavigationRequestIdRef: { current: null },
        conversationLoadRequestIdRef,
        historyLoadRequestIdRef: { current: 0 },
        realtimeMessageBufferRef: { current: null },
      });

      const promise = loadConversationMessages('c1');
      // Simulate a newer request arriving before this one resolves
      conversationLoadRequestIdRef.current += 1;
      resolveFetch({ messages: [{ id: 'm1', role: 'user', parts: [] }], hasMore: false });
      await promise;

      // Stale response is ignored
      expect(store.state.messageIds).toEqual([]);
    });

    it('ignores stale response when activeConversationId changed during fetch', async () => {
      const store = new ChatStore();
      store.setActiveConversation('c1');

      let resolveFetch!: (value: any) => void;
      const adapter = createAdapter({
        listMessages: vi.fn().mockReturnValue(
          new Promise((resolve) => {
            resolveFetch = resolve;
          }),
        ),
      });

      const { loadConversationMessages } = createConversationActions({
        store,
        runtimeRef: { current: { adapter } },
        setRuntimeError: vi.fn(),
        stopStreaming: vi.fn(),
        keepStreamOnSwitch: () => false,
        conversationNavigationRequestIdRef: { current: null },
        conversationLoadRequestIdRef: { current: 0 },
        historyLoadRequestIdRef: { current: 0 },
        realtimeMessageBufferRef: { current: null },
      });

      const promise = loadConversationMessages('c1');
      // Simulate conversation switch while loading
      store.setActiveConversation('c2');
      resolveFetch({ messages: [{ id: 'm1', role: 'user', parts: [] }], hasMore: false });
      await promise;

      expect(store.state.messageIds).toEqual([]);
    });

    it('sets HISTORY_ERROR via setRuntimeError on failure', async () => {
      const store = new ChatStore();
      store.setActiveConversation('c1');

      const setRuntimeError = vi.fn();
      const adapter = createAdapter({
        listMessages: vi.fn().mockRejectedValue(new Error('Network error')),
      });

      const { loadConversationMessages } = createConversationActions({
        store,
        runtimeRef: { current: { adapter } },
        setRuntimeError,
        stopStreaming: vi.fn(),
        keepStreamOnSwitch: () => false,
        conversationNavigationRequestIdRef: { current: null },
        conversationLoadRequestIdRef: { current: 0 },
        historyLoadRequestIdRef: { current: 0 },
        realtimeMessageBufferRef: { current: null },
      });

      await loadConversationMessages('c1');

      expect(setRuntimeError).toHaveBeenCalledTimes(1);
      expect(setRuntimeError.mock.calls[0][0].code).toBe('HISTORY_ERROR');
      expect(setRuntimeError.mock.calls[0][0].message).toBe('Network error');
    });

    it('ignores failure when requestId is stale', async () => {
      const store = new ChatStore();
      store.setActiveConversation('c1');

      const conversationLoadRequestIdRef = { current: 0 };
      const setRuntimeError = vi.fn();
      let rejectFetch!: (err: Error) => void;

      const adapter = createAdapter({
        listMessages: vi.fn().mockReturnValue(
          new Promise((_, reject) => {
            rejectFetch = reject;
          }),
        ),
      });

      const { loadConversationMessages } = createConversationActions({
        store,
        runtimeRef: { current: { adapter } },
        setRuntimeError,
        stopStreaming: vi.fn(),
        keepStreamOnSwitch: () => false,
        conversationNavigationRequestIdRef: { current: null },
        conversationLoadRequestIdRef,
        historyLoadRequestIdRef: { current: 0 },
        realtimeMessageBufferRef: { current: null },
      });

      const promise = loadConversationMessages('c1');
      conversationLoadRequestIdRef.current += 1;
      rejectFetch(new Error('Stale error'));
      await promise;

      expect(setRuntimeError).not.toHaveBeenCalled();
    });
  });

  describe('loadMoreHistory', () => {
    it('returns early when there is no active conversation', async () => {
      const store = new ChatStore();
      const adapter = createAdapter({ listMessages: vi.fn() });

      const { loadMoreHistory } = createConversationActions({
        store,
        runtimeRef: { current: { adapter } },
        setRuntimeError: vi.fn(),
        stopStreaming: vi.fn(),
        keepStreamOnSwitch: () => false,
        conversationNavigationRequestIdRef: { current: null },
        conversationLoadRequestIdRef: { current: 0 },
        historyLoadRequestIdRef: { current: 0 },
        realtimeMessageBufferRef: { current: null },
      });

      await loadMoreHistory();

      expect(adapter.listMessages).not.toHaveBeenCalled();
    });

    it('calls listMessages with cursor and prepends results to the front', async () => {
      const store = new ChatStore({
        initialMessages: [{ id: 'm2', role: 'user', parts: [] }],
      });
      store.setActiveConversation('c1');

      const olderMessages: ChatMessage[] = [{ id: 'm1', role: 'user', parts: [] }];
      const adapter = createAdapter({
        listMessages: vi.fn().mockResolvedValue({
          messages: olderMessages,
          cursor: null,
          hasMore: false,
        }),
      });

      const { loadMoreHistory } = createConversationActions({
        store,
        runtimeRef: { current: { adapter } },
        setRuntimeError: vi.fn(),
        stopStreaming: vi.fn(),
        keepStreamOnSwitch: () => false,
        conversationNavigationRequestIdRef: { current: null },
        conversationLoadRequestIdRef: { current: 0 },
        historyLoadRequestIdRef: { current: 0 },
        realtimeMessageBufferRef: { current: null },
      });

      await loadMoreHistory();

      expect(store.state.messageIds).toEqual(['m1', 'm2']);
      expect(store.state.hasMoreHistory).toBe(false);
    });

    it('falls back to adapter.loadMore when listMessages is absent', async () => {
      const store = new ChatStore();
      store.setActiveConversation('c1');

      const loadMore = vi.fn().mockResolvedValue({
        messages: [{ id: 'm1', role: 'user', parts: [] }],
        hasMore: false,
      });
      const adapter: ChatAdapter = {
        sendMessage: vi.fn().mockResolvedValue(
          new ReadableStream({
            start(c) {
              c.close();
            },
          }),
        ),
        loadMore,
      };

      const { loadMoreHistory } = createConversationActions({
        store,
        runtimeRef: { current: { adapter } },
        setRuntimeError: vi.fn(),
        stopStreaming: vi.fn(),
        keepStreamOnSwitch: () => false,
        conversationNavigationRequestIdRef: { current: null },
        conversationLoadRequestIdRef: { current: 0 },
        historyLoadRequestIdRef: { current: 0 },
        realtimeMessageBufferRef: { current: null },
      });

      await loadMoreHistory();

      expect(loadMore).toHaveBeenCalledTimes(1);
      expect(store.state.messageIds).toEqual(['m1']);
    });

    it('sets HISTORY_ERROR on failure', async () => {
      const store = new ChatStore();
      store.setActiveConversation('c1');
      const setRuntimeError = vi.fn();

      const adapter = createAdapter({
        listMessages: vi.fn().mockRejectedValue(new Error('Pagination failed')),
      });

      const { loadMoreHistory } = createConversationActions({
        store,
        runtimeRef: { current: { adapter } },
        setRuntimeError,
        stopStreaming: vi.fn(),
        keepStreamOnSwitch: () => false,
        conversationNavigationRequestIdRef: { current: null },
        conversationLoadRequestIdRef: { current: 0 },
        historyLoadRequestIdRef: { current: 0 },
        realtimeMessageBufferRef: { current: null },
      });

      await loadMoreHistory();

      expect(setRuntimeError).toHaveBeenCalledTimes(1);
      expect(setRuntimeError.mock.calls[0][0].code).toBe('HISTORY_ERROR');
    });

    function setupPendingHistory() {
      const store = new ChatStore();
      store.setActiveConversation('c1');
      const requests: ReturnType<typeof createDeferred<ChatListMessagesResult>>[] = [];
      const setRuntimeError = vi.fn();
      const listMessages = vi.fn(() => {
        const request = createDeferred<ChatListMessagesResult>();
        requests.push(request);
        return request.promise;
      });
      const actions = createConversationActions({
        store,
        runtimeRef: { current: { adapter: createAdapter({ listMessages }) } },
        setRuntimeError,
        stopStreaming: vi.fn(),
        keepStreamOnSwitch: () => false,
        conversationNavigationRequestIdRef: { current: null },
        conversationLoadRequestIdRef: { current: 0 },
        historyLoadRequestIdRef: { current: 0 },
        realtimeMessageBufferRef: { current: null },
      });
      return { store, requests, setRuntimeError, ...actions };
    }

    it('drops an older page that resolves after the conversation was left and reopened', async () => {
      const { store, requests, loadConversationMessages, loadMoreHistory, setActiveConversation } =
        setupPendingHistory();
      const firstPage: ChatListMessagesResult = {
        messages: [{ id: 'm3', role: 'user', parts: [] }],
        cursor: 'before-m3',
        hasMore: true,
      };

      const initial = loadConversationMessages('c1');
      requests[0].resolve(firstPage);
      await initial;

      const older = loadMoreHistory();
      requests[1].resolve({
        messages: [{ id: 'm2', role: 'user', parts: [] }],
        cursor: 'before-m2',
        hasMore: true,
      });
      await older;

      const stale = loadMoreHistory();
      void setActiveConversation('c2');
      const reopened = setActiveConversation('c1');
      requests[4].resolve(firstPage);
      await reopened;

      requests[2].resolve({
        messages: [{ id: 'm1', role: 'user', parts: [] }],
        cursor: 'before-m1',
        hasMore: false,
      });
      await stale;

      expect(store.state.messageIds).toEqual(['m3']);
      expect(store.state.historyCursor).toBe('before-m3');
      expect(store.state.hasMoreHistory).toBe(true);
      expect(store.state.isLoadingHistory).toBe(false);
    });

    it('ignores the failure of an older page requested before the conversation was reopened', async () => {
      const { store, requests, setRuntimeError, loadMoreHistory, setActiveConversation } =
        setupPendingHistory();
      store.setMessages([{ id: 'm2', role: 'user', parts: [] }]);
      store.setHistoryState({ cursor: 'before-m2', hasMore: true });

      const stale = loadMoreHistory();
      void setActiveConversation('c2');
      const reopened = setActiveConversation('c1');
      requests[2].resolve({
        messages: [{ id: 'm3', role: 'user', parts: [] }],
        cursor: 'before-m3',
        hasMore: true,
      });
      await reopened;

      requests[0].reject(new Error('Network error'));
      await stale;

      expect(setRuntimeError).not.toHaveBeenCalled();
      expect(store.state.isLoadingHistory).toBe(false);
    });

    it('ignores an overlapping older page that settles after newer pages were applied', async () => {
      const { store, requests, loadMoreHistory } = setupPendingHistory();
      store.setMessages([{ id: 'm3', role: 'user', parts: [] }]);
      store.setHistoryState({ cursor: 'before-m3', hasMore: true });
      const olderPage: ChatListMessagesResult = {
        messages: [{ id: 'm2', role: 'user', parts: [] }],
        cursor: 'before-m2',
        hasMore: true,
      };

      const overlapping = loadMoreHistory();
      const older = loadMoreHistory();
      requests[1].resolve(olderPage);
      await older;

      const oldest = loadMoreHistory();
      requests[2].resolve({
        messages: [{ id: 'm1', role: 'user', parts: [] }],
        cursor: undefined,
        hasMore: false,
      });
      await oldest;

      requests[0].resolve(olderPage);
      await overlapping;

      expect(store.state.messageIds).toEqual(['m1', 'm2', 'm3']);
      expect(store.state.historyCursor).toBeUndefined();
      expect(store.state.hasMoreHistory).toBe(false);
    });

    it('applies a page requested just before the conversation is loaded without a first-page fetch', async () => {
      const store = new ChatStore();
      store.setActiveConversation('c1');
      const page = createDeferred<ChatListMessagesResult>();
      const { loadConversationMessages, loadMoreHistory } = createConversationActions({
        store,
        runtimeRef: {
          current: { adapter: createAdapter({ loadMore: vi.fn(() => page.promise) }) },
        },
        setRuntimeError: vi.fn(),
        stopStreaming: vi.fn(),
        keepStreamOnSwitch: () => false,
        conversationNavigationRequestIdRef: { current: null },
        conversationLoadRequestIdRef: { current: 0 },
        historyLoadRequestIdRef: { current: 0 },
        realtimeMessageBufferRef: { current: null },
      });

      // A child's mount effect runs before the provider's, which then loads the conversation.
      const pending = loadMoreHistory();
      await loadConversationMessages('c1', { resetWhenUndefined: false });
      page.resolve({ messages: [{ id: 'm1', role: 'user', parts: [] }], hasMore: false });
      await pending;

      expect(store.state.messageIds).toEqual(['m1']);
    });

    it("does not keep the older page's cursor when a subscriber leaves the conversation as the page is prepended", async () => {
      const { store, requests, loadMoreHistory } = setupPendingHistory();
      store.setMessages([{ id: 'm3', role: 'user', parts: [] }]);
      store.setHistoryState({ cursor: 'before-m3', hasMore: true });
      const unsubscribe = store.registerStoreEffect(
        (state) => state.messageIds,
        (_, messageIds) => {
          if (messageIds.includes('m2')) {
            unsubscribe();
            store.setActiveConversation(undefined);
            store.resetMessages();
          }
        },
      );

      const older = loadMoreHistory();
      requests[0].resolve({
        messages: [{ id: 'm2', role: 'user', parts: [] }],
        cursor: 'before-m2',
        hasMore: true,
      });
      await older;

      expect(store.state.historyCursor).toBeUndefined();
      expect(store.state.hasMoreHistory).toBe(false);
      expect(store.state.messageIds).toEqual([]);
    });
  });

  describe('setActiveConversation', () => {
    it('no-ops when setting the same conversation id', async () => {
      const store = new ChatStore();
      store.setActiveConversation('c1');
      const stopStreaming = vi.fn();
      const adapter = createAdapter({ listMessages: vi.fn() });

      const { setActiveConversation } = createConversationActions({
        store,
        runtimeRef: { current: { adapter } },
        setRuntimeError: vi.fn(),
        stopStreaming,
        keepStreamOnSwitch: () => false,
        conversationNavigationRequestIdRef: { current: null },
        conversationLoadRequestIdRef: { current: 0 },
        historyLoadRequestIdRef: { current: 0 },
        realtimeMessageBufferRef: { current: null },
      });

      await setActiveConversation('c1');

      expect(stopStreaming).not.toHaveBeenCalled();
      expect(adapter.listMessages).not.toHaveBeenCalled();
    });

    it('stops streaming, marks the requested conversation during the switch, and loads messages', async () => {
      const store = new ChatStore();
      store.setActiveConversation('c1');
      const stopStreaming = vi.fn();
      const conversationNavigationRequestIdRef = { current: null };
      const onChange = vi.fn(() => conversationNavigationRequestIdRef.current);
      store.subscribe(onChange);

      const messages: ChatMessage[] = [{ id: 'm1', role: 'user', parts: [] }];
      const adapter = createAdapter({
        listMessages: vi.fn().mockResolvedValue({ messages, hasMore: false }),
      });

      const { setActiveConversation } = createConversationActions({
        store,
        runtimeRef: { current: { adapter } },
        setRuntimeError: vi.fn(),
        stopStreaming,
        keepStreamOnSwitch: () => false,
        conversationNavigationRequestIdRef,
        conversationLoadRequestIdRef: { current: 0 },
        historyLoadRequestIdRef: { current: 0 },
        realtimeMessageBufferRef: { current: null },
      });

      await setActiveConversation('c2');

      expect(stopStreaming).toHaveBeenCalledTimes(1);
      expect(store.state.activeConversationId).toBe('c2');
      expect(onChange).toHaveReturnedWith('c2');
      // No controller effect consumes the request here.
      expect(conversationNavigationRequestIdRef.current).toBe('c2');
      expect(store.state.messageIds).toEqual(['m1']);
    });
  });

  describe('historyStatus', () => {
    function setup(adapter: ReturnType<typeof createAdapter>) {
      const store = new ChatStore();
      store.setActiveConversation('c1');
      const setRuntimeError = vi.fn();
      const actions = createConversationActions({
        store,
        runtimeRef: { current: { adapter } },
        setRuntimeError,
        stopStreaming: vi.fn(),
        keepStreamOnSwitch: () => false,
        conversationNavigationRequestIdRef: { current: null },
        conversationLoadRequestIdRef: { current: 0 },
        historyLoadRequestIdRef: { current: 0 },
        realtimeMessageBufferRef: { current: null },
      });
      return { store, setRuntimeError, ...actions };
    }

    it('goes loading → loaded for the initial page, including an empty conversation', async () => {
      const deferred = createDeferred();
      const { store, loadConversationMessages } = setup(
        createAdapter({ listMessages: vi.fn().mockReturnValue(deferred.promise) }),
      );

      expect(store.state.historyStatus).toBe('idle');
      const promise = loadConversationMessages('c1');
      expect(store.state.historyStatus).toBe('loading');

      deferred.resolve({ messages: [], hasMore: false });
      await promise;

      expect(store.state.historyStatus).toBe('loaded');
      expect(store.state.messageIds).toEqual([]);
    });

    it('goes loading → error when the initial page rejects', async () => {
      const deferred = createDeferred();
      const { store, loadConversationMessages } = setup(
        createAdapter({ listMessages: vi.fn().mockReturnValue(deferred.promise) }),
      );

      const promise = loadConversationMessages('c1');
      expect(store.state.historyStatus).toBe('loading');

      deferred.reject(new Error('Network error'));
      await promise;

      expect(store.state.historyStatus).toBe('error');
    });

    it('is not affected by loadMoreHistory', async () => {
      const deferred = createDeferred();
      const { store, loadMoreHistory } = setup(
        createAdapter({ listMessages: vi.fn().mockReturnValue(deferred.promise) }),
      );
      store.setHistoryStatus('loaded');

      const promise = loadMoreHistory();
      expect(store.state.historyStatus).toBe('loaded');

      deferred.resolve({ messages: [{ id: 'older', role: 'user', parts: [] }], hasMore: false });
      await promise;

      expect(store.state.historyStatus).toBe('loaded');
    });

    it('resets to idle when switching to a conversation without history to load', async () => {
      const { store, loadConversationMessages } = setup(createAdapter());
      store.setHistoryStatus('loaded');

      await loadConversationMessages(undefined);

      expect(store.state.historyStatus).toBe('idle');
    });
  });

  describe('isLoadingHistory', () => {
    it('is true while the initial listMessages fetch is in flight and false after it resolves', async () => {
      const store = new ChatStore();
      store.setActiveConversation('c1');

      const deferred = createDeferred();
      const adapter = createAdapter({
        listMessages: vi.fn().mockReturnValue(deferred.promise),
      });

      const { loadConversationMessages } = createConversationActions({
        store,
        runtimeRef: { current: { adapter } },
        setRuntimeError: vi.fn(),
        stopStreaming: vi.fn(),
        keepStreamOnSwitch: () => false,
        conversationNavigationRequestIdRef: { current: null },
        conversationLoadRequestIdRef: { current: 0 },
        historyLoadRequestIdRef: { current: 0 },
        realtimeMessageBufferRef: { current: null },
      });

      expect(store.state.isLoadingHistory).toBe(false);

      const promise = loadConversationMessages('c1');

      expect(store.state.isLoadingHistory).toBe(true);

      deferred.resolve({
        messages: [{ id: 'm1', role: 'user', parts: [] }],
        hasMore: false,
      });
      await promise;

      expect(store.state.isLoadingHistory).toBe(false);
      expect(store.state.messageIds).toEqual(['m1']);
    });

    it('is reset to false when the initial listMessages fetch rejects', async () => {
      const store = new ChatStore();
      store.setActiveConversation('c1');

      const deferred = createDeferred();
      const setRuntimeError = vi.fn();
      const adapter = createAdapter({
        listMessages: vi.fn().mockReturnValue(deferred.promise),
      });

      const { loadConversationMessages } = createConversationActions({
        store,
        runtimeRef: { current: { adapter } },
        setRuntimeError,
        stopStreaming: vi.fn(),
        keepStreamOnSwitch: () => false,
        conversationNavigationRequestIdRef: { current: null },
        conversationLoadRequestIdRef: { current: 0 },
        historyLoadRequestIdRef: { current: 0 },
        realtimeMessageBufferRef: { current: null },
      });

      const promise = loadConversationMessages('c1');

      expect(store.state.isLoadingHistory).toBe(true);

      deferred.reject(new Error('Network error'));
      await promise;

      expect(store.state.isLoadingHistory).toBe(false);
      expect(setRuntimeError).toHaveBeenCalledTimes(1);
      expect(setRuntimeError.mock.calls[0][0].code).toBe('HISTORY_ERROR');
    });

    it('is true while loadMoreHistory is in flight and false after it resolves', async () => {
      const store = new ChatStore();
      store.setActiveConversation('c1');
      store.setHistoryState({ cursor: 'cursor-1', hasMore: true });

      const deferred = createDeferred();
      const adapter = createAdapter({
        listMessages: vi.fn().mockReturnValue(deferred.promise),
      });

      const { loadMoreHistory } = createConversationActions({
        store,
        runtimeRef: { current: { adapter } },
        setRuntimeError: vi.fn(),
        stopStreaming: vi.fn(),
        keepStreamOnSwitch: () => false,
        conversationNavigationRequestIdRef: { current: null },
        conversationLoadRequestIdRef: { current: 0 },
        historyLoadRequestIdRef: { current: 0 },
        realtimeMessageBufferRef: { current: null },
      });

      const promise = loadMoreHistory();

      expect(store.state.isLoadingHistory).toBe(true);
      expect(adapter.listMessages).toHaveBeenCalledWith(
        expect.objectContaining({ conversationId: 'c1', cursor: 'cursor-1' }),
      );

      deferred.resolve({
        messages: [{ id: 'older', role: 'user', parts: [] }],
        hasMore: false,
      });
      await promise;

      expect(store.state.isLoadingHistory).toBe(false);
      expect(store.state.messageIds).toEqual(['older']);
    });

    it('is reset to false when loadMoreHistory rejects', async () => {
      const store = new ChatStore();
      store.setActiveConversation('c1');

      const deferred = createDeferred();
      const setRuntimeError = vi.fn();
      const adapter = createAdapter({
        listMessages: vi.fn().mockReturnValue(deferred.promise),
      });

      const { loadMoreHistory } = createConversationActions({
        store,
        runtimeRef: { current: { adapter } },
        setRuntimeError,
        stopStreaming: vi.fn(),
        keepStreamOnSwitch: () => false,
        conversationNavigationRequestIdRef: { current: null },
        conversationLoadRequestIdRef: { current: 0 },
        historyLoadRequestIdRef: { current: 0 },
        realtimeMessageBufferRef: { current: null },
      });

      const promise = loadMoreHistory();

      expect(store.state.isLoadingHistory).toBe(true);

      deferred.reject(new Error('Pagination failed'));
      await promise;

      expect(store.state.isLoadingHistory).toBe(false);
      expect(setRuntimeError).toHaveBeenCalledTimes(1);
      expect(setRuntimeError.mock.calls[0][0].code).toBe('HISTORY_ERROR');
    });

    it('flips around the deprecated loadMore fallback as well', async () => {
      const store = new ChatStore();
      store.setActiveConversation('c1');

      const deferred = createDeferred();
      const loadMore = vi.fn().mockReturnValue(deferred.promise);
      const adapter: ChatAdapter = {
        sendMessage: vi.fn().mockResolvedValue(
          new ReadableStream({
            start(c) {
              c.close();
            },
          }),
        ),
        loadMore,
      };

      const { loadMoreHistory } = createConversationActions({
        store,
        runtimeRef: { current: { adapter } },
        setRuntimeError: vi.fn(),
        stopStreaming: vi.fn(),
        keepStreamOnSwitch: () => false,
        conversationNavigationRequestIdRef: { current: null },
        conversationLoadRequestIdRef: { current: 0 },
        historyLoadRequestIdRef: { current: 0 },
        realtimeMessageBufferRef: { current: null },
      });

      const promise = loadMoreHistory();

      expect(store.state.isLoadingHistory).toBe(true);

      deferred.resolve({
        messages: [{ id: 'older', role: 'user', parts: [] }],
        hasMore: false,
      });
      await promise;

      expect(store.state.isLoadingHistory).toBe(false);
      expect(loadMore).toHaveBeenCalledTimes(1);
    });

    it('stays false on loadConversationMessages no-op paths', async () => {
      const storeWithoutConversation = new ChatStore();
      const adapterWithoutListMessages = createAdapter();
      delete (adapterWithoutListMessages as any).listMessages;

      const { loadConversationMessages } = createConversationActions({
        store: storeWithoutConversation,
        runtimeRef: { current: { adapter: adapterWithoutListMessages } },
        setRuntimeError: vi.fn(),
        stopStreaming: vi.fn(),
        keepStreamOnSwitch: () => false,
        conversationNavigationRequestIdRef: { current: null },
        conversationLoadRequestIdRef: { current: 0 },
        historyLoadRequestIdRef: { current: 0 },
        realtimeMessageBufferRef: { current: null },
      });

      // conversationId == null
      await loadConversationMessages(undefined);
      expect(storeWithoutConversation.state.isLoadingHistory).toBe(false);

      // adapter without listMessages
      storeWithoutConversation.setActiveConversation('c1');
      await loadConversationMessages('c1');
      expect(storeWithoutConversation.state.isLoadingHistory).toBe(false);
    });

    it('stays false on loadMoreHistory no-op paths', async () => {
      // No active conversation
      const storeWithoutConversation = new ChatStore();
      const adapter = createAdapter({ listMessages: vi.fn() });

      const actionsWithoutConversation = createConversationActions({
        store: storeWithoutConversation,
        runtimeRef: { current: { adapter } },
        setRuntimeError: vi.fn(),
        stopStreaming: vi.fn(),
        keepStreamOnSwitch: () => false,
        conversationNavigationRequestIdRef: { current: null },
        conversationLoadRequestIdRef: { current: 0 },
        historyLoadRequestIdRef: { current: 0 },
        realtimeMessageBufferRef: { current: null },
      });

      await actionsWithoutConversation.loadMoreHistory();
      expect(storeWithoutConversation.state.isLoadingHistory).toBe(false);

      // Adapter with neither listMessages nor loadMore
      const storeWithConversation = new ChatStore();
      storeWithConversation.setActiveConversation('c1');
      const bareAdapter = createAdapter();
      delete (bareAdapter as any).listMessages;
      delete (bareAdapter as any).loadMore;

      const actionsWithBareAdapter = createConversationActions({
        store: storeWithConversation,
        runtimeRef: { current: { adapter: bareAdapter } },
        setRuntimeError: vi.fn(),
        stopStreaming: vi.fn(),
        keepStreamOnSwitch: () => false,
        conversationNavigationRequestIdRef: { current: null },
        conversationLoadRequestIdRef: { current: 0 },
        historyLoadRequestIdRef: { current: 0 },
        realtimeMessageBufferRef: { current: null },
      });

      await actionsWithBareAdapter.loadMoreHistory();
      expect(storeWithConversation.state.isLoadingHistory).toBe(false);
    });

    it('is not cleared by a stale request when switching conversations mid-flight', async () => {
      const store = new ChatStore();
      store.setActiveConversation('c1');

      const deferredByConversation: Record<string, ReturnType<typeof createDeferred<any>>> = {
        c1: createDeferred(),
        c2: createDeferred(),
      };
      const adapter = createAdapter({
        listMessages: vi.fn(
          ({ conversationId }: { conversationId: string }) =>
            deferredByConversation[conversationId].promise,
        ),
      });

      const { loadConversationMessages, setActiveConversation } = createConversationActions({
        store,
        runtimeRef: { current: { adapter } },
        setRuntimeError: vi.fn(),
        stopStreaming: vi.fn(),
        keepStreamOnSwitch: () => false,
        conversationNavigationRequestIdRef: { current: null },
        conversationLoadRequestIdRef: { current: 0 },
        historyLoadRequestIdRef: { current: 0 },
        realtimeMessageBufferRef: { current: null },
      });

      const firstLoad = loadConversationMessages('c1');
      expect(store.state.isLoadingHistory).toBe(true);

      const switchPromise = setActiveConversation('c2');
      expect(store.state.isLoadingHistory).toBe(true);

      // The stale c1 request settles while c2 is still loading: the flag must stay true.
      deferredByConversation.c1.resolve({
        messages: [{ id: 'stale', role: 'user', parts: [] }],
        hasMore: false,
      });
      await firstLoad;
      expect(store.state.isLoadingHistory).toBe(true);

      deferredByConversation.c2.resolve({
        messages: [{ id: 'fresh', role: 'user', parts: [] }],
        hasMore: false,
      });
      await switchPromise;

      expect(store.state.isLoadingHistory).toBe(false);
      expect(store.state.messageIds).toEqual(['fresh']);
    });

    it('is reset by resetMessages when switching to a conversation with no history work (uncontrolled)', async () => {
      const store = new ChatStore();
      store.setActiveConversation('c1');

      const deferred = createDeferred();
      const adapter = createAdapter({
        listMessages: vi.fn().mockReturnValue(deferred.promise),
      });

      const { loadConversationMessages, setActiveConversation } = createConversationActions({
        store,
        runtimeRef: { current: { adapter } },
        setRuntimeError: vi.fn(),
        stopStreaming: vi.fn(),
        keepStreamOnSwitch: () => false,
        conversationNavigationRequestIdRef: { current: null },
        conversationLoadRequestIdRef: { current: 0 },
        historyLoadRequestIdRef: { current: 0 },
        realtimeMessageBufferRef: { current: null },
      });

      const firstLoad = loadConversationMessages('c1');
      expect(store.state.isLoadingHistory).toBe(true);

      // Switching to no conversation resets messages (uncontrolled) and the flag with them.
      await setActiveConversation(undefined);
      expect(store.state.isLoadingHistory).toBe(false);

      deferred.resolve({ messages: [], hasMore: false });
      await firstLoad;
      expect(store.state.isLoadingHistory).toBe(false);
    });

    it('keeps the flag true until the newest request settles when loadMoreHistory races a reload', async () => {
      const store = new ChatStore();
      store.setActiveConversation('c1');
      store.setHistoryState({ cursor: 'cursor-1', hasMore: true });

      const loadMoreDeferred = createDeferred();
      const reloadDeferred = createDeferred();
      const listMessages = vi
        .fn()
        .mockReturnValueOnce(loadMoreDeferred.promise)
        .mockReturnValueOnce(reloadDeferred.promise);
      const adapter = createAdapter({ listMessages });

      const { loadConversationMessages, loadMoreHistory } = createConversationActions({
        store,
        runtimeRef: { current: { adapter } },
        setRuntimeError: vi.fn(),
        stopStreaming: vi.fn(),
        keepStreamOnSwitch: () => false,
        conversationNavigationRequestIdRef: { current: null },
        conversationLoadRequestIdRef: { current: 0 },
        historyLoadRequestIdRef: { current: 0 },
        realtimeMessageBufferRef: { current: null },
      });

      const loadMorePromise = loadMoreHistory();
      expect(store.state.isLoadingHistory).toBe(true);

      const reloadPromise = loadConversationMessages('c1');
      expect(store.state.isLoadingHistory).toBe(true);

      // The older (loadMoreHistory) request settles first: the flag must stay true.
      loadMoreDeferred.resolve({ messages: [], hasMore: false });
      await loadMorePromise;
      expect(store.state.isLoadingHistory).toBe(true);

      reloadDeferred.resolve({ messages: [], hasMore: false });
      await reloadPromise;
      expect(store.state.isLoadingHistory).toBe(false);
    });

    it('stays transiently true in controlled mode after setActiveConversation(undefined) until the stale request settles', async () => {
      const store = new ChatStore({ messages: [userMessage] });
      store.setActiveConversation('c1');

      const deferred = createDeferred();
      const adapter = createAdapter({
        listMessages: vi.fn().mockReturnValue(deferred.promise),
      });

      const { loadConversationMessages, setActiveConversation } = createConversationActions({
        store,
        runtimeRef: { current: { adapter } },
        setRuntimeError: vi.fn(),
        stopStreaming: vi.fn(),
        keepStreamOnSwitch: () => false,
        conversationNavigationRequestIdRef: { current: null },
        conversationLoadRequestIdRef: { current: 0 },
        historyLoadRequestIdRef: { current: 0 },
        realtimeMessageBufferRef: { current: null },
      });

      const firstLoad = loadConversationMessages('c1');
      expect(store.state.isLoadingHistory).toBe(true);

      // Controlled messages: resetMessages is skipped and no new request bumps the
      // ownership ref, so the flag stays true while the stale request is pending.
      await setActiveConversation(undefined);
      expect(store.state.isLoadingHistory).toBe(true);

      deferred.resolve({ messages: [], hasMore: false });
      await firstLoad;
      expect(store.state.isLoadingHistory).toBe(false);
    });
  });
});
