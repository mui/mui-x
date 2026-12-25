import type * as React from 'react';
import type { ChatAdapter, ChatListMessagesResult } from '../../adapters';
import type { ChatStore } from '../../store';
import type { ChatError } from '../../types/chat-error';
import type { AdapterRealtimeMessageBuffer } from './realtimeMessageBuffer';
import type { InFlightRun } from './sendMessageActions';
import { createRuntimeError, getErrorMessage } from './useChatControllerHelpers';

export interface ConversationActionsRuntimeRef<Cursor = string> {
  adapter: ChatAdapter<Cursor>;
}

interface ConversationSwitch {
  completion: Promise<void>;
  reject: (error: unknown) => void;
  // The first error to rethrow on routes without a promise.
  thrown?: { error: unknown };
  load?: Promise<void>;
  isRemoval?: boolean;
  // The conversation the stream was already kept or stopped for, before its id was published.
  left?: { id: string | undefined; keepsStream: boolean };
  // `isStreaming` stays `true` after a stop, until the reset or the end of the stream.
  stopPhase?: 'stopping' | 'stopped';
  nestedSwitches: number;
}

export function createConversationActions<Cursor = string>(params: {
  store: ChatStore<Cursor>;
  runtimeRef: React.MutableRefObject<ConversationActionsRuntimeRef<Cursor>>;
  setRuntimeError: (error: ChatError | null) => void;
  stopStreaming: () => void;
  keepStreamOnSwitch: (conversationId: string | undefined) => boolean;
  inFlightRunRef: React.MutableRefObject<InFlightRun | null>;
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
    inFlightRunRef,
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
      attempt?: (write: () => void) => void;
      onStale?: () => void;
    } = {},
  ): Promise<void> {
    conversationLoadRequestIdRef.current += 1;
    const requestId = conversationLoadRequestIdRef.current;
    const { resetWhenUndefined = true, attempt = (write) => write(), onStale } = options;
    const shouldResetMessages = resetWhenUndefined && store.parameters.messages === undefined;

    // Store writes notify synchronously, so a subscriber may switch again during any of them.
    const isStale = () =>
      requestId !== conversationLoadRequestIdRef.current ||
      store.state.activeConversationId !== conversationId;

    const held = realtimeMessageBufferRef.current;
    const { adapter } = runtimeRef.current;
    // A render can switch adapters before the subscription changes.
    const replayBuffer = () =>
      held?.adapter === adapter &&
      realtimeMessageBufferRef.current === held &&
      runtimeRef.current.adapter === adapter
        ? held.buffer
        : null;

    const publish = (write: () => void) => {
      attempt(write);
      if (isStale()) {
        onStale?.();
        return false;
      }
      return true;
    };

    const resetMessages = () => {
      const { isStreaming, streamingConversationId, activeStreamAbortController } = store.state;
      store.resetMessages();
      // A reply that a callback of the switch already sent here must stay stoppable.
      if (
        isStreaming &&
        streamingConversationId === conversationId &&
        activeStreamAbortController &&
        !activeStreamAbortController.signal.aborted
      ) {
        store.setActiveStreamAbortController(activeStreamAbortController);
        store.setStreaming(true, conversationId);
      }
    };
    if (shouldResetMessages && !publish(resetMessages)) {
      return;
    }

    if (conversationId == null || !adapter.listMessages) {
      if (shouldResetMessages && conversationId != null) {
        const replay = () => {
          if (replayBuffer()) {
            replayHeldMessages(conversationId);
          } else {
            held?.buffer.clear(conversationId);
          }
        };
        if (!publish(replay)) {
          return;
        }
      }
      publish(() => store.setHistoryStatus('idle'));
      return;
    }

    historyLoadRequestIdRef.current += 1;
    const historyRequestId = historyLoadRequestIdRef.current;

    try {
      if (
        !publish(() => store.setHistoryLoading(true)) ||
        !publish(() => store.setHistoryStatus('loading'))
      ) {
        return;
      }

      let request: Promise<ChatListMessagesResult<Cursor>>;
      try {
        request = adapter.listMessages({
          conversationId,
          direction: 'backward',
        });
      } catch (error) {
        if (isStale()) {
          onStale?.();
        }
        throw error;
      }
      const result = await request;

      if (isStale()) {
        return;
      }

      const hasMore = result.hasMore ?? false;
      const buffer = replayBuffer();
      store.setMessages(buffer?.flush(conversationId, result.messages, hasMore) ?? result.messages);
      if (!buffer) {
        held?.buffer.clear(conversationId);
      }
      if (isStale()) {
        return;
      }
      store.setHistoryState({ cursor: result.cursor, hasMore });
      if (isStale()) {
        return;
      }
      store.setHistoryStatus('loaded');
      if (isStale()) {
        return;
      }
      store.setError(null);
    } catch (error) {
      if (isStale()) {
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

    historyLoadRequestIdRef.current += 1;
    const historyRequestId = historyLoadRequestIdRef.current;
    store.setHistoryLoading(true);

    try {
      let result: ChatListMessagesResult<Cursor> | undefined;

      if (runtimeRef.current.adapter.listMessages) {
        result = await runtimeRef.current.adapter.listMessages({
          conversationId,
          cursor: store.state.historyCursor,
          direction: 'backward',
        });
      } else if (runtimeRef.current.adapter.loadMore) {
        result = await runtimeRef.current.adapter.loadMore(store.state.historyCursor);
      }

      if (!result) {
        return;
      }

      if (store.state.activeConversationId !== conversationId) {
        return;
      }

      store.prependMessages(result.messages);
      store.setHistoryState({
        cursor: result.cursor,
        hasMore: result.hasMore ?? false,
      });
      store.setError(null);
    } catch (error) {
      if (store.state.activeConversationId !== conversationId) {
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
            cursor: store.state.historyCursor as Cursor | undefined,
          },
        ),
      );
    } finally {
      if (historyRequestId === historyLoadRequestIdRef.current) {
        store.setHistoryLoading(false);
      }
    }
  }

  const unsettled = Symbol('unsettled');
  // The last conversation whose stream and thread settled. A stale load or give-up leaves it unsettled.
  let settledId: string | undefined | typeof unsettled = store.state.activeConversationId;
  let currentSwitch: ConversationSwitch | null = null;
  // The last switch while its page loads. `settled` always resolves, unlike `completion`.
  let loadingSwitch: { settled: Promise<void>; finish: () => void } | null = null;

  // An error from user code must not skip the rest of the switch.
  function attempt(current: ConversationSwitch, step: () => void, isRethrown = false): void {
    try {
      step();
    } catch (error) {
      current.reject(error);
      if (isRethrown) {
        current.thrown ??= { error };
      }
    }
  }

  function startLoad(
    current: ConversationSwitch,
    id: string | undefined,
    resetWhenUndefined = true,
  ) {
    current.load = loadConversationMessages(id, {
      resetWhenUndefined,
      attempt: (write) => attempt(current, write),
      onStale: () => {
        settledId = unsettled;
      },
    });
    // Also reports the error of a load that this switch replaces.
    current.load.catch(current.reject);
  }

  function hasStreamToStop({ stopPhase }: ConversationSwitch): boolean {
    const { isStreaming, activeStreamAbortController: controller } = store.state;
    const run = inFlightRunRef.current;
    const isAbortable = controller != null && !controller.signal.aborted;
    // `isStreaming` is `false` while a disconnected run waits to reconnect.
    return isStreaming
      ? stopPhase === undefined || isAbortable
      : isAbortable && run != null && !run.isFinished;
  }

  // Returns whether the stream is kept. Its messages are the reply's, so they are not reloaded.
  function keepOrStopStream(
    current: ConversationSwitch,
    id: string | undefined,
    shouldStop: () => boolean,
  ): boolean {
    // Only throws once the stream is kept.
    let keepsStream = true;
    attempt(
      current,
      () => {
        keepsStream = keepStreamOnSwitch(id);
      },
      true,
    );
    if (!keepsStream && shouldStop()) {
      current.stopPhase = 'stopping';
      attempt(current, stopStreaming, true);
      current.stopPhase = 'stopped';
    }
    return keepsStream;
  }

  // Runs before `id` is published, so a stream that a callback starts is never taken for the one left.
  // Returns `false` when user code opened another conversation meanwhile: that one wins.
  function leaveConversation(
    current: ConversationSwitch,
    id: string | undefined,
    shouldStop: () => boolean,
  ): boolean {
    const previousId = store.state.activeConversationId;
    const nestedSwitches = current.nestedSwitches;
    const keepsStream = keepOrStopStream(current, id, shouldStop);
    const activeId = store.state.activeConversationId;
    // A removal of the conversation being left opens nothing, so the destination still stands.
    const wasRemoved = activeId === undefined && current.isRemoval === true;
    if (activeId !== previousId && !wasRemoved) {
      return false;
    }
    // A switch away and back during the stop may have started a stream; it is left too.
    if (
      !keepsStream &&
      // Unless it was started for the destination, which a nested switch already reached.
      !(activeId === id && store.state.isStreaming && store.state.streamingConversationId === id) &&
      current.nestedSwitches !== nestedSwitches &&
      hasStreamToStop(current)
    ) {
      attempt(current, stopStreaming, true);
    }
    current.left = { id, keepsStream };
    return true;
  }

  function settle(current: ConversationSwitch, id: string | undefined): void {
    settledId = id;
    current.load = undefined;
    loadingSwitch?.finish();

    const { left } = current;
    current.left = undefined;
    const keepsStream =
      left && left.id === id
        ? left.keepsStream
        : keepOrStopStream(
            current,
            id,
            () =>
              hasStreamToStop(current) &&
              !(store.state.isStreaming && store.state.streamingConversationId === id),
          );
    if (keepsStream) {
      // A first page still pending must not replace the kept reply, nor leave `'loading'` behind.
      conversationLoadRequestIdRef.current += 1;
      attempt(current, () => store.setHistoryStatus('idle'));
      attempt(current, () => store.setHistoryLoading(false));
      if (store.state.activeConversationId === id) {
        attempt(current, () => replayHeldMessages(id), true);
      }
      return;
    }
    if (store.state.activeConversationId !== id) {
      return;
    }
    if (current.isRemoval) {
      // A load leaves controlled messages, and their history cursor, to the parent.
      const clear =
        id === undefined
          ? store.resetMessages
          : () => store.setHistoryState({ cursor: undefined, hasMore: false });
      attempt(current, clear, true);
      if (id === undefined || store.state.activeConversationId !== id) {
        return;
      }
    }
    startLoad(current, id);
  }

  // Runs `operation` with the user code it calls, then settles for the conversation left active.
  function runSwitch(operation: (current: ConversationSwitch) => void): ConversationSwitch {
    if (currentSwitch) {
      // Once another conversation has been opened, its stream has to be checked again.
      if (currentSwitch.left?.id !== store.state.activeConversationId) {
        currentSwitch.left = undefined;
      }
      currentSwitch.nestedSwitches += 1;
      operation(currentSwitch);
      return currentSwitch;
    }

    let resolve!: (value?: Promise<void>) => void;
    let reject!: ConversationSwitch['reject'];
    const completion = new Promise<void>((res, rej) => {
      resolve = res;
      reject = rej;
    });
    const current: ConversationSwitch = { completion, reject, nestedSwitches: 0 };
    const previousRun = inFlightRunRef.current;
    const previousRunConversationId = previousRun?.conversationId;
    const wasStreaming = store.state.isStreaming;
    const previousStreamingId = store.state.streamingConversationId;
    currentSwitch = current;
    try {
      attempt(current, () => operation(current), true);
      attempt(
        current,
        () => {
          // After a switch back, only a stream started or kept for another conversation needs settling.
          const run = inFlightRunRef.current;
          const { isStreaming, streamingConversationId } = store.state;
          if (
            store.state.activeConversationId === settledId &&
            (!isStreaming ||
              streamingConversationId === settledId ||
              // A controller present after a stop belongs to a stream started since.
              (wasStreaming &&
                streamingConversationId === previousStreamingId &&
                !(current.stopPhase && store.state.activeStreamAbortController))) &&
            (!run ||
              run.conversationId === settledId ||
              (run === previousRun && run.conversationId === previousRunConversationId))
          ) {
            return;
          }
          for (let pass = 0; pass < 100; pass += 1) {
            const id = store.state.activeConversationId;
            settle(current, id);
            if (settledId === store.state.activeConversationId) {
              return;
            }
          }
          settledId = unsettled;
          current.load = undefined;
          conversationLoadRequestIdRef.current += 1;
          if (store.state.historyStatus === 'loading') {
            attempt(current, () => store.setHistoryStatus('idle'));
            attempt(current, () => store.setHistoryLoading(false));
          }
          throw new Error(
            'Chat: The active conversation changed more than 100 times during one switch.\n' +
              'A callback or store subscriber that opens another conversation every time a thread is reset or starts loading never lets the switch settle.\n' +
              'Make that code stop switching once the conversation it wants is active.',
          );
        },
        true,
      );
    } finally {
      currentSwitch = null;
    }

    if (current.load) {
      let markSettled!: () => void;
      const settled = new Promise<void>((res) => {
        markSettled = res;
      });
      const loading = {
        settled,
        finish() {
          if (loadingSwitch === loading) {
            loadingSwitch = null;
          }
          resolve();
          markSettled();
        },
      };
      loadingSwitch = loading;
      current.load.then(loading.finish, loading.finish);
    } else {
      resolve(loadingSwitch?.settled);
    }
    return current;
  }

  // For the routes without a promise: errors surface where the switch was made.
  function runSwitchOrThrow(operation: (current: ConversationSwitch) => void): void {
    const isNested = currentSwitch != null;
    const { completion, thrown } = runSwitch(operation);
    if (!isNested && thrown) {
      completion.catch(() => {});
      throw thrown.error;
    }
  }

  // Nested switches to another conversation share the outer switch's promise.
  function setActiveConversation(id: string | undefined): Promise<void> {
    if (store.state.activeConversationId === id && settledId !== unsettled) {
      return Promise.resolve();
    }

    return runSwitch((current) => {
      // Calls `adapter.stop()` even with nothing in flight. Inside a stop, only for a stream started since.
      const shouldStop = () => current.stopPhase !== 'stopping' || hasStreamToStop(current);
      if (leaveConversation(current, id, shouldStop)) {
        attempt(current, () => store.setActiveConversation(id));
      }
    }).completion;
  }

  function removeActiveConversation(): void {
    runSwitchOrThrow((current) => {
      current.isRemoval = true;
      if (leaveConversation(current, undefined, () => hasStreamToStop(current))) {
        store.setActiveConversation(undefined);
      }
    });
  }

  function loadInitialMessages(): void {
    const id = store.state.activeConversationId;
    if (id != null) {
      runSwitch((current) => startLoad(current, id, false));
    }
  }

  return {
    loadConversationMessages,
    loadInitialMessages,
    loadMoreHistory,
    removeActiveConversation,
    runSwitchOrThrow,
    setActiveConversation,
  };
}
