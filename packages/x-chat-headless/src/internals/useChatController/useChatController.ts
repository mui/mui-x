'use client';
import * as React from 'react';
import { useStoreEffect } from '@mui/x-internals/useStoreEffect';
import type { ChatAdapter } from '../../adapters';
import { asCursorAgnosticChatStore } from '../../store';
import type { ChatStore } from '../../store';
import type {
  ChatAddToolApproveResponseInput,
  ChatMessage,
  ChatOnData,
  ChatOnError,
  ChatOnFinish,
  ChatOnToolCall,
} from '../../types';
import type { ChatError } from '../../types/chat-error';
import type { UseChatSendMessageInput } from '../../types/chat-callbacks';
import {
  getMessages,
  createRuntimeError,
  getErrorMessage,
  getMessageIdFromError,
} from './useChatControllerHelpers';
import { hasConversationConflict } from '../../stream/streamHelpers';
import { createRealtimeActions } from './realtimeActions';
import { createConversationActions } from './conversationActions';
import { createRealtimeMessageBuffer } from './realtimeMessageBuffer';
import type { AdapterRealtimeMessageBuffer } from './realtimeMessageBuffer';
import { createSendMessageActions, markConversationsSeen } from './sendMessageActions';
import type { InFlightRun } from './sendMessageActions';
import { createTypingActions } from './typingActions';
import type { ChatFeatures } from '../../ChatProvider';

export type { UseChatSendMessageInput };

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export interface ChatRuntimeActions<Cursor = string> {
  sendMessage(input: UseChatSendMessageInput): Promise<void>;
  stopStreaming(): void;
  loadMoreHistory(): Promise<void>;
  setActiveConversation(id: string | undefined): Promise<void>;
  retry(messageId: string): Promise<void>;
  regenerate(messageId: string): Promise<void>;
  setError(error: ChatError | null): void;
  addToolApprovalResponse(input: ChatAddToolApproveResponseInput): Promise<void>;
}

interface UseChatControllerReturnValue<Cursor = string> {
  actions: ChatRuntimeActions<Cursor>;
  sendMessageIfIdle(input: UseChatSendMessageInput): Promise<void> | null;
}

interface UseChatControllerParameters<Cursor = string> {
  store: ChatStore<Cursor>;
  adapter: ChatAdapter<Cursor>;
  onToolCall?: ChatOnToolCall;
  onFinish?: ChatOnFinish;
  onData?: ChatOnData;
  onError?: ChatOnError;
  streamFlushInterval?: number;
  features?: ChatFeatures;
}

export function useChatController<Cursor = string>({
  store,
  adapter,
  onToolCall,
  onFinish,
  onData,
  onError,
  streamFlushInterval,
  features,
}: UseChatControllerParameters<Cursor>): UseChatControllerReturnValue<Cursor> {
  const runtimeRef = React.useRef({
    adapter,
    onToolCall,
    onFinish,
    onData,
    onError,
    streamFlushInterval,
    features,
  });
  const assistantMessageIdByUserMessageIdRef = React.useRef(new Map<string, string>());
  const inFlightRunRef = React.useRef<InFlightRun | null>(null);
  // Only skip the change the action handles itself. `undefined` is a destination, so null means idle.
  const conversationNavigationRequestIdRef = React.useRef<string | undefined | null>(null);
  const conversationLoadRequestIdRef = React.useRef(0);
  const historyLoadRequestIdRef = React.useRef(0);
  const realtimeMessageBufferRef = React.useRef<AdapterRealtimeMessageBuffer | null>(null);
  const storeUnknown = asCursorAgnosticChatStore(store);

  runtimeRef.current = {
    adapter,
    onToolCall,
    onFinish,
    onData,
    onError,
    streamFlushInterval,
    features,
  };

  const setRuntimeError = React.useCallback(
    (error: ChatError | null) => {
      store.setError(error);

      const messageId = getMessageIdFromError(error);
      if (messageId) {
        store.setMessageError(messageId, error);
      }

      if (error) {
        runtimeRef.current.onError?.(error);
      }
    },
    [store],
  );

  const stopStreaming = React.useCallback(() => {
    const run = inFlightRunRef.current;
    // A reply that already ended, or was stopped before, has nothing left to cancel on the server.
    // One that ended on a conflicting `start` still has: its request is cancelled right after.
    const isCancelling =
      run != null && !run.isStopRequested && (!run.isFinished || hasConversationConflict(run));
    if (isCancelling) {
      // The run stays in the slot until the adapter settles; a later stop or unmount must skip it.
      run.isStopRequested = true;
    }
    store.state.activeStreamAbortController?.abort();
    store.setActiveStreamAbortController(null);
    if (isCancelling) {
      runtimeRef.current.adapter.stop?.();
    }
  }, [store]);

  // Keeps an unscoped stream when the active conversation becomes the one it belongs to: the id its
  // `start` chunk reported or, without one, a conversation added while it streams. Returns whether kept.
  const keepStreamOnSwitch = React.useCallback(
    (nextConversationId: string | undefined) => {
      const run = inFlightRunRef.current;
      const { activeStreamAbortController: controller, conversationIds } = store.state;
      // A run that finished or was stopped is never kept; one waiting to reconnect still is.
      if (
        !run ||
        run.isFinished ||
        run.conversationId != null ||
        !controller ||
        controller.signal.aborted ||
        nextConversationId == null
      ) {
        return false;
      }

      // `conversationIds` rather than `conversationsById`, so ids like `__proto__` are matched exactly.
      const belongsToRun =
        run.reportedConversationId != null
          ? run.reportedConversationId === nextConversationId
          : conversationIds.includes(nextConversationId) &&
            run.isAddedById.get(nextConversationId) !== false;
      if (!belongsToRun) {
        return false;
      }

      run.conversationId = nextConversationId;
      run.isConversationInferred = run.reportedConversationId == null;
      // While reconnecting, the reconnect sets the streaming scope from the run.
      if (store.state.isStreaming) {
        store.setStreaming(true, nextConversationId);
      }
      // Deferred because controlled messages may be syncing from props now, which drops writes.
      queueMicrotask(() => {
        // Skip when the user has moved on, so another conversation's messages are not relabelled.
        if (
          inFlightRunRef.current !== run ||
          store.state.activeConversationId !== nextConversationId
        ) {
          return;
        }
        const messages = getMessages(storeUnknown);
        if (messages.some((message) => message.conversationId == null)) {
          store.setMessages(
            messages.map((message) =>
              message.conversationId == null
                ? { ...message, conversationId: nextConversationId }
                : message,
            ),
          );
        }
      });
      return true;
    },
    [store, storeUnknown],
  );

  // Conversations that appear while an unscoped run streams may be its new one.
  useStoreEffect(
    store,
    (state) => state.conversationIds,
    (_, conversationIds) => {
      markConversationsSeen(inFlightRunRef.current, conversationIds, true);
    },
  );

  const conversationActions = React.useMemo(
    () =>
      createConversationActions({
        store,
        runtimeRef,
        setRuntimeError,
        stopStreaming,
        keepStreamOnSwitch,
        conversationNavigationRequestIdRef,
        conversationLoadRequestIdRef,
        historyLoadRequestIdRef,
        realtimeMessageBufferRef,
      }),

    [setRuntimeError, stopStreaming, keepStreamOnSwitch, store],
  );
  const { loadConversationMessages, loadMoreHistory, setActiveConversation, replayHeldMessages } =
    conversationActions;

  const { sendMessage, sendMessageIfIdle, retry, regenerate, pruneAttachmentsByMessageIds } =
    React.useMemo(
      () =>
        createSendMessageActions({
          store,
          storeUnknown,
          runtimeRef,
          setRuntimeError,
          assistantMessageIdByUserMessageIdRef,
          inFlightRunRef,
        }),

      [setRuntimeError, store, storeUnknown],
    );

  const setError = React.useCallback<ChatRuntimeActions<Cursor>['setError']>(
    (error) => {
      if (error == null) {
        store.setError(null);
        return;
      }

      setRuntimeError(error);
    },
    [setRuntimeError, store],
  );

  const addToolApprovalResponse = React.useCallback<
    ChatRuntimeActions<Cursor>['addToolApprovalResponse']
  >(
    async ({ id, approved, reason }) => {
      const assistantMessage = getMessages(storeUnknown).find(
        (message) =>
          message.role === 'assistant' &&
          message.parts.some(
            (part) =>
              (part.type === 'tool' || part.type === 'dynamic-tool') &&
              (part.toolInvocation.toolCallId === id || part.toolInvocation.approvalId === id),
          ),
      );

      // Snapshot the previous parts so we can roll back if the adapter call
      // rejects (#6). Without this, the optimistic mutation that flipped the
      // tool invocation to `approval-responded` would persist even though the
      // adapter never confirmed the response, leaving the UI permanently out
      // of sync with the server.
      const previousParts = assistantMessage?.parts;

      if (assistantMessage) {
        store.updateMessage(assistantMessage.id, {
          parts: assistantMessage.parts.map((part) => {
            if (
              (part.type !== 'tool' && part.type !== 'dynamic-tool') ||
              (part.toolInvocation.toolCallId !== id && part.toolInvocation.approvalId !== id)
            ) {
              return part;
            }

            return {
              ...part,
              toolInvocation: {
                ...part.toolInvocation,
                state: 'approval-responded',
                approval: {
                  approved,
                  reason,
                },
              },
            } as typeof part;
          }) as ChatMessage['parts'],
        });
      }

      try {
        await runtimeRef.current.adapter.addToolApprovalResponse?.({
          id,
          approved,
          reason,
        });
      } catch (error) {
        if (assistantMessage && previousParts) {
          store.updateMessage(assistantMessage.id, { parts: previousParts });
        }

        setRuntimeError(
          createRuntimeError(
            'SEND_ERROR',
            getErrorMessage('Unable to send the tool approval response.', error),
            'adapter',
            true,
            true,
            { id },
          ),
        );
      }
    },
    [setRuntimeError, store, storeUnknown],
  );

  const {
    handleComposerValueChange,
    handleActiveConversationChange,
    syncTypingSignal,
    disposeTyping,
  } = React.useMemo(() => createTypingActions({ store: storeUnknown, runtimeRef }), [storeUnknown]);

  React.useEffect(() => {
    let isDisposed = false;

    if (!adapter.listConversations) {
      return undefined;
    }

    void adapter
      .listConversations()
      .then((result) => {
        if (isDisposed) {
          return;
        }

        // Loaded conversations already existed, so a stream in flight cannot belong to them.
        markConversationsSeen(
          inFlightRunRef.current,
          result.conversations.map(({ id }) => id),
          false,
        );
        store.setConversations(result.conversations);
      })
      .catch((error) => {
        if (isDisposed) {
          return;
        }

        setRuntimeError(
          createRuntimeError(
            'HISTORY_ERROR',
            getErrorMessage('Unable to load conversations.', error),
            'adapter',
            true,
            true,
          ),
        );
      });

    return () => {
      isDisposed = true;
    };
  }, [adapter, setRuntimeError, store]);

  React.useEffect(() => {
    let isDisposed = false;
    let cleanup: (() => void) | undefined;

    // Kept across reconnects to the same adapter (e.g. `<Activity>`), replaced when it changes.
    if (realtimeMessageBufferRef.current?.adapter !== adapter) {
      realtimeMessageBufferRef.current = { adapter, buffer: createRealtimeMessageBuffer() };
    }
    const realtimeMessageBuffer = realtimeMessageBufferRef.current.buffer;

    if (!adapter.subscribe) {
      return undefined;
    }

    const { handleRealtimeEvent } = createRealtimeActions({
      store: storeUnknown,
      stopStreaming,
      inFlightRunRef,
      conversationNavigationRequestIdRef,
      realtimeMessageBuffer,
    });

    void Promise.resolve(
      adapter.subscribe({
        onEvent(event) {
          if (!isDisposed) {
            handleRealtimeEvent(event);
          }
        },
      }),
    )
      .then((resolvedCleanup) => {
        if (isDisposed) {
          resolvedCleanup?.();
          return;
        }

        cleanup = resolvedCleanup ?? undefined;
      })
      .catch((error) => {
        if (isDisposed) {
          return;
        }

        setRuntimeError(
          createRuntimeError(
            'REALTIME_ERROR',
            getErrorMessage('Unable to subscribe to chat updates.', error),
            'adapter',
            true,
            true,
          ),
        );
      });

    return () => {
      isDisposed = true;
      cleanup?.();
    };
  }, [adapter, setRuntimeError, stopStreaming, storeUnknown]);

  useStoreEffect(
    store,
    (state) => state.messageIds,
    (_, nextMessageIds) => {
      pruneAttachmentsByMessageIds(nextMessageIds);
    },
  );

  useStoreEffect(
    store,
    (state) => state.activeConversationId,
    (_, nextActiveConversationId) => {
      const requestedId = conversationNavigationRequestIdRef.current;
      conversationNavigationRequestIdRef.current = null;
      if (requestedId === nextActiveConversationId) {
        return;
      }

      const { isStreaming, streamingConversationId } = store.state;
      if (isStreaming && streamingConversationId !== nextActiveConversationId) {
        // A kept stream is the new conversation's reply, so its messages are not reloaded.
        const loadId = conversationLoadRequestIdRef.current;
        if (keepStreamOnSwitch(nextActiveConversationId)) {
          // A listener notified while the stream was adopted may have opened another conversation.
          if (
            store.state.activeConversationId === nextActiveConversationId &&
            conversationLoadRequestIdRef.current === loadId
          ) {
            replayHeldMessages(nextActiveConversationId);
          }
          return;
        }
        stopStreaming();
      }
      void loadConversationMessages(nextActiveConversationId);
    },
  );

  // Outbound typing signals (feature-gated via `features.typingSignal`). The
  // conversation subscription is registered before the composer one so that,
  // when a single controlled `setState` changes both keys, the old
  // conversation's `false` is flushed before the composer transition runs.
  useStoreEffect(store, (state) => state.activeConversationId, handleActiveConversationChange);
  useStoreEffect(store, (state) => state.composerValue, handleComposerValueChange);

  const typingSignalEnabled = features?.typingSignal === true;
  React.useEffect(() => {
    // Runs at mount (seeds a non-empty `initialComposerValue` draft) and on flag flips.
    syncTypingSignal(typingSignalEnabled);
  }, [typingSignalEnabled, syncTypingSignal]);

  React.useEffect(() => () => disposeTyping(), [disposeTyping]);

  React.useEffect(() => {
    if (store.state.activeConversationId != null) {
      void loadConversationMessages(store.state.activeConversationId, {
        resetWhenUndefined: false,
      });
    }
  }, [loadConversationMessages, store]);

  // On unmount, the store has already aborted and cleared its controller, so `stopStreaming`
  // relies on the run to know whether a response was in flight.
  React.useEffect(() => stopStreaming, [stopStreaming]);

  const actions = React.useMemo(
    () => ({
      sendMessage,
      stopStreaming,
      loadMoreHistory,
      setActiveConversation,
      retry,
      regenerate,
      setError,
      addToolApprovalResponse,
    }),
    [
      addToolApprovalResponse,
      loadMoreHistory,
      regenerate,
      retry,
      sendMessage,
      setActiveConversation,
      setError,
      stopStreaming,
    ],
  );

  return { actions, sendMessageIfIdle };
}
