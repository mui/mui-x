import type * as React from 'react';
import type { ChatAdapter, ChatListMessagesResult } from '../../adapters';
import type { ChatStore } from '../../store';
import type { ChatError } from '../../types/chat-error';
import type { AdapterRealtimeMessageBuffer } from './realtimeMessageBuffer';
import { createRuntimeError, getErrorMessage } from './useChatControllerHelpers';

export interface ConversationActionsRuntimeRef<Cursor = string> {
  adapter: ChatAdapter<Cursor>;
}

export function createConversationActions<Cursor = string>(params: {
  store: ChatStore<Cursor>;
  runtimeRef: React.MutableRefObject<ConversationActionsRuntimeRef<Cursor>>;
  setRuntimeError: (error: ChatError | null) => void;
  stopStreaming: () => void;
  keepStreamOnSwitch: (conversationId: string | undefined) => boolean;
  conversationNavigationRequestIdRef: React.MutableRefObject<string | undefined | null>;
  conversationLoadRequestIdRef: React.MutableRefObject<number>;
  historyLoadRequestIdRef: React.MutableRefObject<number>;
  realtimeMessageBufferRef: React.RefObject<AdapterRealtimeMessageBuffer | null>;
}) {
  const {
    store,
    runtimeRef,
    setRuntimeError,
    stopStreaming,
    keepStreamOnSwitch,
    conversationNavigationRequestIdRef,
    conversationLoadRequestIdRef,
    historyLoadRequestIdRef,
    realtimeMessageBufferRef,
  } = params;

  function replayHeldMessages(conversationId: string | undefined) {
    const held = realtimeMessageBufferRef.current;
    if (conversationId == null || !held) {
      return;
    }

    // Held messages predate the current thread, which keeps its own copy and position of a shared id.
    const currentIds = new Set(store.state.messageIds);
    const messages = held.buffer
      .flush(conversationId, [], false)
      .filter((message) => !currentIds.has(message.id));
    if (held.adapter === runtimeRef.current.adapter && messages.length > 0) {
      store.setMessages([
        ...messages,
        ...store.state.messageIds.map((id) => store.state.messagesById[id]),
      ]);
    }
  }

  async function loadConversationMessages(
    conversationId: string | undefined,
    options: {
      resetWhenUndefined?: boolean;
    } = {},
  ): Promise<void> {
    conversationLoadRequestIdRef.current += 1;
    const requestId = conversationLoadRequestIdRef.current;
    const { resetWhenUndefined = true } = options;
    const shouldResetMessages = resetWhenUndefined && store.parameters.messages === undefined;

    if (conversationId == null) {
      if (shouldResetMessages) {
        store.resetMessages();
      }
      store.setHistoryStatus('idle');
      return;
    }

    const held = realtimeMessageBufferRef.current;
    const { adapter } = runtimeRef.current;
    const isCurrentLoad = () =>
      requestId === conversationLoadRequestIdRef.current &&
      store.state.activeConversationId === conversationId;
    // A render can switch adapters before the subscription changes.
    const replayBuffer = () =>
      held?.adapter === adapter &&
      realtimeMessageBufferRef.current === held &&
      runtimeRef.current.adapter === adapter
        ? held.buffer
        : null;

    if (!adapter.listMessages) {
      if (shouldResetMessages) {
        store.resetMessages();
        if (!isCurrentLoad()) {
          return;
        }

        if (replayBuffer()) {
          replayHeldMessages(conversationId);
        } else {
          held?.buffer.clear(conversationId);
        }
      }
      store.setHistoryStatus('idle');
      return;
    }

    if (shouldResetMessages) {
      store.resetMessages();
    }

    historyLoadRequestIdRef.current += 1;
    const historyRequestId = historyLoadRequestIdRef.current;
    store.setHistoryLoading(true);
    store.setHistoryStatus('loading');

    try {
      const result = await adapter.listMessages({
        conversationId,
        direction: 'backward',
      });

      if (!isCurrentLoad()) {
        return;
      }

      const hasMore = result.hasMore ?? false;
      const buffer = replayBuffer();
      store.setMessages(buffer?.flush(conversationId, result.messages, hasMore) ?? result.messages);
      if (!buffer) {
        held?.buffer.clear(conversationId);
      }
      store.setHistoryState({ cursor: result.cursor, hasMore });
      store.setHistoryStatus('loaded');
      store.setError(null);
    } catch (error) {
      if (!isCurrentLoad()) {
        return;
      }

      // Nothing stays held for an open conversation: the retry fetches these from the backend,
      // and a kept copy could later undo a change made to the visible thread.
      held?.buffer.clear(conversationId);
      store.setHistoryStatus('error');
      setRuntimeError(
        createRuntimeError(
          'HISTORY_ERROR',
          getErrorMessage('Unable to load conversation history.', error),
          'history',
          true,
          true,
          {
            conversationId,
          },
        ),
      );
    } finally {
      if (historyRequestId === historyLoadRequestIdRef.current) {
        store.setHistoryLoading(false);
      }
    }
  }

  async function loadMoreHistory(): Promise<void> {
    const conversationId = store.state.activeConversationId;

    if (!conversationId) {
      return;
    }

    if (!runtimeRef.current.adapter.listMessages && !runtimeRef.current.adapter.loadMore) {
      return;
    }

    const cursor = store.state.historyCursor;
    // Once the cursor moved (the first page was reloaded, or another older page was applied), this
    // page no longer directly precedes the current messages. `Object.is` keeps a `NaN` cursor equal.
    const isOutdated = () =>
      store.state.activeConversationId !== conversationId ||
      !Object.is(store.state.historyCursor, cursor);

    historyLoadRequestIdRef.current += 1;
    const historyRequestId = historyLoadRequestIdRef.current;
    store.setHistoryLoading(true);

    try {
      let result: ChatListMessagesResult<Cursor> | undefined;

      if (runtimeRef.current.adapter.listMessages) {
        result = await runtimeRef.current.adapter.listMessages({
          conversationId,
          cursor,
          direction: 'backward',
        });
      } else if (runtimeRef.current.adapter.loadMore) {
        result = await runtimeRef.current.adapter.loadMore(cursor);
      }

      if (!result) {
        return;
      }

      if (isOutdated()) {
        return;
      }

      store.prependMessages(result.messages);
      // Prepending notifies subscribers; one of them may have left the conversation.
      if (isOutdated()) {
        return;
      }
      store.setHistoryState({
        cursor: result.cursor,
        hasMore: result.hasMore ?? false,
      });
      store.setError(null);
    } catch (error) {
      if (isOutdated()) {
        return;
      }

      setRuntimeError(
        createRuntimeError(
          'HISTORY_ERROR',
          getErrorMessage('Unable to load more message history.', error),
          'history',
          true,
          true,
          {
            conversationId,
            cursor,
          },
        ),
      );
    } finally {
      if (historyRequestId === historyLoadRequestIdRef.current) {
        store.setHistoryLoading(false);
      }
    }
  }

  async function setActiveConversation(id: string | undefined): Promise<void> {
    const previousId = store.state.activeConversationId;
    if (previousId === id) {
      return;
    }

    const loadId = conversationLoadRequestIdRef.current;
    // A kept stream is the new conversation's reply, so its messages are not reloaded.
    const keepsStream = keepStreamOnSwitch(id);
    if (!keepsStream) {
      stopStreaming();
    }
    // A listener notified by the stream change may have navigated already.
    if (conversationLoadRequestIdRef.current !== loadId) {
      return;
    }
    conversationNavigationRequestIdRef.current = id;
    try {
      store.setActiveConversation(id);
    } finally {
      // A hidden provider reads the request when it is revealed, so it stays while it still holds.
      if (store.state.activeConversationId !== id) {
        conversationNavigationRequestIdRef.current = null;
      }
    }
    // A change listener may have opened another conversation and even switched back.
    const activeId = store.state.activeConversationId;
    if (conversationLoadRequestIdRef.current !== loadId || activeId === previousId) {
      return;
    }
    if (keepsStream && activeId === id) {
      replayHeldMessages(id);
    } else {
      await loadConversationMessages(activeId);
    }
  }

  return { loadConversationMessages, loadMoreHistory, setActiveConversation, replayHeldMessages };
}
