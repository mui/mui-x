import type * as React from 'react';
import type { ChatAdapter, ChatListMessagesResult } from '../../adapters';
import type { ChatStore } from '../../store';
import type { ChatError } from '../../types/chat-error';
import type { InFlightRun } from './sendMessageActions';
import { createRuntimeError, getErrorMessage } from './useChatControllerHelpers';

export interface ConversationActionsRuntimeRef<Cursor = string> {
  adapter: ChatAdapter<Cursor>;
}

interface ConversationSwitch {
  completion: Promise<void>;
  reject: (error: unknown) => void;
  thrown?: { error: unknown };
  load?: Promise<void>;
  isAction?: boolean;
  isRemoval?: boolean;
  stoppedRun?: InFlightRun | null;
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
  } = params;

  async function loadConversationMessages(
    conversationId: string | undefined,
    options: {
      resetWhenUndefined?: boolean;
      attempt?: (write: () => void) => void;
    } = {},
  ): Promise<void> {
    conversationLoadRequestIdRef.current += 1;
    const requestId = conversationLoadRequestIdRef.current;
    const { resetWhenUndefined = true, attempt = (write) => write() } = options;
    const shouldResetMessages = resetWhenUndefined && store.parameters.messages === undefined;

    // Store writes notify synchronously, so a subscriber may switch again during any of them.
    const isStale = () =>
      requestId !== conversationLoadRequestIdRef.current ||
      store.state.activeConversationId !== conversationId;

    const publish = (write: () => void) => {
      attempt(write);
      return !isStale();
    };

    if (shouldResetMessages && !publish(store.resetMessages)) {
      return;
    }

    if (conversationId == null || !runtimeRef.current.adapter.listMessages) {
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

      const result = await runtimeRef.current.adapter.listMessages({
        conversationId,
        direction: 'backward',
      });

      if (isStale()) {
        return;
      }

      store.setMessages(result.messages);
      if (isStale()) {
        return;
      }
      store.setHistoryState({
        cursor: result.cursor,
        hasMore: result.hasMore ?? false,
      });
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
  let settledId: string | undefined | typeof unsettled = store.state.activeConversationId;
  let currentSwitch: ConversationSwitch | null = null;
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
    });
    // Also reports the error of a load that this switch replaces.
    current.load.catch(current.reject);
  }

  function shouldStopStream(current: ConversationSwitch, id: string | undefined): boolean {
    const {
      isStreaming,
      streamingConversationId,
      activeStreamAbortController: controller,
    } = store.state;
    const run = inFlightRunRef.current;
    if (current.stoppedRun === run) {
      return false;
    }
    if (isStreaming) {
      return streamingConversationId !== id;
    }
    // `isStreaming` is `false` while a disconnected run waits to reconnect.
    const isWaitingToReconnect =
      run != null && !run.isFinished && controller != null && !controller.signal.aborted;
    // With nothing in flight, only the `setActiveConversation` action calls `adapter.stop()`.
    return isWaitingToReconnect || current.isAction === true;
  }

  function settle(current: ConversationSwitch, id: string | undefined): void {
    settledId = id;
    current.load = undefined;
    loadingSwitch?.finish();

    // Only throws once the stream is kept. Its messages are the reply's, so they are not reloaded.
    let keepsStream = true;
    attempt(
      current,
      () => {
        keepsStream = keepStreamOnSwitch(id);
      },
      true,
    );
    if (keepsStream) {
      return;
    }

    if (shouldStopStream(current, id)) {
      current.stoppedRun = inFlightRunRef.current;
      attempt(current, stopStreaming, true);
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
      operation(currentSwitch);
      return currentSwitch;
    }

    let resolve!: (value?: Promise<void>) => void;
    let reject!: ConversationSwitch['reject'];
    const completion = new Promise<void>((res, rej) => {
      resolve = res;
      reject = rej;
    });
    const current: ConversationSwitch = { completion, reject };
    const previousRun = inFlightRunRef.current;
    currentSwitch = current;
    try {
      attempt(current, () => operation(current), true);
      attempt(
        current,
        () => {
          // After a switch back, only a run started for another conversation needs settling.
          const run = inFlightRunRef.current;
          if (
            store.state.activeConversationId === settledId &&
            (!run || run === previousRun || run.conversationId === settledId)
          ) {
            return;
          }
          for (let pass = 0; pass < 100; pass += 1) {
            const id = store.state.activeConversationId;
            settle(current, id);
            if (store.state.activeConversationId === id) {
              return;
            }
          }
          settledId = unsettled;
          current.load = undefined;
          conversationLoadRequestIdRef.current += 1;
          throw /* minify-error-disabled */ new Error(
            'MUI X Chat: The active conversation changed more than 100 times during one switch.\n' +
              'A callback or store subscriber that opens another conversation every time a thread is reset or starts loading never lets the switch settle.\n' +
              'Make that code stop switching once the conversation it wants is active.',
          );
        },
        true,
      );
      if (settledId === unsettled && store.state.historyStatus === 'loading') {
        attempt(current, () => store.setHistoryStatus('idle'));
        attempt(current, () => store.setHistoryLoading(false));
      }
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

  // Not `async`: calls made during one switch share its promise, so one handler covers its error.
  function setActiveConversation(id: string | undefined): Promise<void> {
    if (store.state.activeConversationId === id && (currentSwitch || settledId !== unsettled)) {
      return currentSwitch?.completion ?? Promise.resolve();
    }

    return runSwitch((current) => {
      current.isAction = true;
      attempt(current, () => store.setActiveConversation(id));
    }).completion;
  }

  function removeActiveConversation(): void {
    runSwitchOrThrow((current) => {
      current.isRemoval = true;
      store.setActiveConversation(undefined);
    });
  }

  // Skipped while a page loads: a child effect may have switched, and Strict Mode mounts twice.
  function loadInitialMessages(): void {
    const id = store.state.activeConversationId;
    if (id != null && !loadingSwitch) {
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
