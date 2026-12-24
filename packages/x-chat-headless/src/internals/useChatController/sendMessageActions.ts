import type * as React from 'react';
import { warnOnce } from '@mui/x-internals/warning';
import type { ChatAdapter } from '../../adapters';
import { processStream } from '../../stream';
import type { ProcessStreamResult, ProcessStreamRun } from '../../stream';
import type { ChatStore } from '../../store';
import type {
  ChatMessage,
  ChatOnData,
  ChatOnError,
  ChatOnFinish,
  ChatOnFinishPayload,
  ChatOnToolCall,
} from '../../types';
import type { ChatDraftAttachment } from '../../types/chat-entities';
import type { ChatError } from '../../types/chat-error';
import { createLocalId } from '../createLocalId';
import type { UseChatSendMessageInput } from '../../types/chat-callbacks';
import {
  getMessages,
  createRuntimeError,
  getErrorMessage,
  findAssistantMessageIdsForRetry,
  removeAssistantMessageIds,
  isFirstPageLoading,
  resolveRegenerateAnchor,
} from './useChatControllerHelpers';
import { getFinishMessage, hasConversationConflict } from '../../stream/streamHelpers';

export interface SendMessageActionsRuntimeRef<Cursor = string> {
  adapter: ChatAdapter<Cursor>;
  streamFlushInterval?: number;
  onToolCall?: ChatOnToolCall;
  onFinish?: ChatOnFinish;
  onData?: ChatOnData;
  onError?: ChatOnError;
}

/** The run being streamed; the controller decides whether a conversation switch keeps it. */
export interface InFlightRun extends ProcessStreamRun {
  /** Whether each conversation the run has seen appeared during the reply; the first sighting wins. */
  isAddedById: Map<string, boolean>;
  signal: AbortSignal;
  /** Set once the stop that aborted the run is over; before that, the stop would also hit a new request. */
  isReplaceable?: boolean;
  /** Set during a stop: only the outermost one may make the run replaceable. */
  isStopping?: boolean;
}

/** Records, for an unscoped run in flight, how it first saw each conversation. */
export function markConversationsSeen(run: InFlightRun | null, ids: string[], isAdded: boolean) {
  if (!run || run.conversationId != null) {
    return;
  }
  ids.forEach((id) => {
    if (!run.isAddedById.has(id)) {
      run.isAddedById.set(id, isAdded);
    }
  });
}

export function createSendMessageActions<Cursor = string>(params: {
  store: ChatStore<Cursor>;
  storeUnknown: ChatStore<unknown>;
  runtimeRef: React.MutableRefObject<SendMessageActionsRuntimeRef<Cursor>>;
  setRuntimeError: (error: ChatError | null) => void;
  assistantMessageIdByUserMessageIdRef: React.MutableRefObject<Map<string, string>>;
  inFlightRunRef: React.MutableRefObject<InFlightRun | null>;
}) {
  const {
    store,
    storeUnknown,
    runtimeRef,
    setRuntimeError,
    assistantMessageIdByUserMessageIdRef,
    inFlightRunRef,
  } = params;

  // Set while a request writes to the store before its run takes the slot, so a subscriber can't send.
  let isStarting = false;
  // While unmounted, a callback of a reply still settling must not start a request nothing can stop.
  let isUnmounted = false;
  const unsettledRuns = new Set<InFlightRun>();
  // The run that last sent each user message; only that run writes its final status.
  const runByUserMessageId = new Map<string, InFlightRun>();
  const attachmentsByUserMessageId = new Map<string, ChatDraftAttachment[]>();

  function pruneAttachmentsByMessageIds(messageIds: readonly string[]) {
    if (attachmentsByUserMessageId.size === 0) {
      return;
    }

    const activeMessageIds = new Set(messageIds);

    for (const messageId of attachmentsByUserMessageId.keys()) {
      if (!activeMessageIds.has(messageId)) {
        attachmentsByUserMessageId.delete(messageId);
      }
    }
  }

  // An aborted run doesn't block the next one while its adapter or callbacks settle. With controlled
  // messages it does: until the parent renders, the store may hold the thread that was left.
  function isBusy(): boolean {
    const run = inFlightRunRef.current;
    const isReplaceable = run?.isReplaceable && store.parameters.messages === undefined;
    return (
      isStarting ||
      store.state.isStreaming ||
      (run != null && !isReplaceable) ||
      (isUnmounted && unsettledRuns.size > 0)
    );
  }

  function setUnmounted(value: boolean) {
    isUnmounted = value;
  }

  function startRun(conversationId: string | undefined, signal: AbortSignal): InFlightRun {
    // Only an unscoped run can be kept on a switch, so only it needs the snapshot.
    const run: InFlightRun = {
      conversationId,
      isAddedById: new Map(
        conversationId == null ? store.state.conversationIds.map((id) => [id, false]) : [],
      ),
      signal,
    };
    if (inFlightRunRef.current) {
      inFlightRunRef.current.isReplaced = true;
    }
    inFlightRunRef.current = run;
    unsettledRuns.add(run);
    isStarting = false;
    return run;
  }

  function endRun(run: InFlightRun) {
    unsettledRuns.delete(run);
    if (inFlightRunRef.current === run) {
      inFlightRunRef.current = null;
    }
  }

  function clearStreaming(run: InFlightRun) {
    if (!run.isReplaced) {
      store.setStreaming(false);
    }
  }

  function reportError(run: InFlightRun, error: ChatError) {
    if (run.isReplaced) {
      runtimeRef.current.onError?.(error);
    } else {
      setRuntimeError(error);
    }
  }

  async function processStreamWithReconnect(
    stream: Awaited<ReturnType<ChatAdapter<Cursor>['sendMessage']>>,
    run: InFlightRun,
    abortController: AbortController,
    fallbackMessageId: string,
    onReplyMessageId?: (messageId: string) => void,
  ): Promise<ProcessStreamResult> {
    const adapter = runtimeRef.current.adapter;
    const shouldDeferFinish = Boolean(adapter.reconnectToStream);
    const onFinishAtStart = runtimeRef.current.onFinish;
    let capturedFinishPayload: ChatOnFinishPayload | undefined;
    run.canReconnect = shouldDeferFinish;
    // A conflicting `start` stops the reading; end the request as `stopStreaming` does, before `onFinish`.
    const endConflictingRequest = () => {
      if (hasConversationConflict(run) && !abortController.signal.aborted) {
        run.isStopping = true;
        try {
          abortController.abort();
          adapter.stop?.();
        } finally {
          run.isStopping = false;
          run.isReplaceable = true;
        }
      }
    };
    const finishAtStart = async (payload: ChatOnFinishPayload) => {
      endConflictingRequest();
      await onFinishAtStart?.(payload);
    };
    const processOptions = {
      run,
      signal: abortController.signal,
      flushInterval: runtimeRef.current.streamFlushInterval,
      onToolCall: runtimeRef.current.onToolCall,
      // Without a listener or a wrapper to run, pass nothing so no unused payload is built.
      onFinish:
        shouldDeferFinish || onReplyMessageId
          ? async (payload: ChatOnFinishPayload) => {
              onReplyMessageId?.(payload.message.id);
              if (shouldDeferFinish) {
                capturedFinishPayload = payload;
              } else {
                await finishAtStart(payload);
              }
            }
          : onFinishAtStart && finishAtStart,
      onData: runtimeRef.current.onData,
      // Unique-per-run fallback the stream binds to when the adapter omits a
      // `messageId` on `start`. A backend-supplied id still overrides it (see
      // processStream's `start` handler), so this only fills the gap — but it
      // guarantees each run targets a distinct assistant message even when the
      // adapter mints no id, instead of all such runs colliding on one id.
      messageId: fallbackMessageId,
    };
    const emitDeferredFinish = async (result: ProcessStreamResult) => {
      endConflictingRequest();
      run.isFinished = true;
      if (!shouldDeferFinish || !runtimeRef.current.onFinish) {
        return;
      }

      await runtimeRef.current.onFinish({
        message: getFinishMessage(
          storeUnknown,
          result.messageId,
          run.conversationId,
          result.status,
        ),
        messages: getMessages(storeUnknown),
        isAbort: result.isAbort,
        isDisconnect: result.isDisconnect,
        isError: result.isError,
        finishReason: result.finishReason,
      });
    };

    let result: ProcessStreamResult;
    try {
      result = await processStream(store, stream, processOptions);
    } catch (error) {
      try {
        if (capturedFinishPayload) {
          await runtimeRef.current.onFinish?.(capturedFinishPayload);
        }
      } catch {
        // The stream's error explains the failed run; a throwing onFinish must not replace it.
      }
      throw error;
    }

    if (
      !result.isDisconnect ||
      !result.messageId ||
      !adapter.reconnectToStream ||
      abortController.signal.aborted
    ) {
      await emitDeferredFinish(result);
      return result;
    }

    run.canReconnect = false;
    // Only decides the final result; onFinish runs after so a throwing callback
    // is not treated as a reconnect failure.
    let finalResult: ProcessStreamResult;
    try {
      // failStream cleared streamingConversationId; the run keeps a scope the controller assigned.
      store.setStreaming(true, run.conversationId);
      const reconnectStream = await adapter.reconnectToStream({
        conversationId: run.conversationId ?? run.reportedConversationId,
        messageId: result.messageId,
        signal: abortController.signal,
      });

      if (!reconnectStream || abortController.signal.aborted) {
        // Before the store write: a subscriber that switches conversations must not keep this run.
        run.isFinished = true;
        clearStreaming(run);
        finalResult = result;
      } else {
        finalResult = await processStream(store, reconnectStream, {
          ...processOptions,
          onFinish: undefined,
          messageId: result.messageId,
          reconnectFromSequence: result.nextSequence,
          seenEventIds: result.seenEventIds,
        });
      }
    } catch (error) {
      run.isFinished = true;
      clearStreaming(run);

      if (abortController.signal.aborted) {
        finalResult = {
          messageId: result.messageId,
          status: 'cancelled',
          isAbort: true,
          isDisconnect: false,
          isError: false,
        };
      } else {
        store.setError(
          createRuntimeError(
            'STREAM_ERROR',
            getErrorMessage('Unable to reconnect to the message stream.', error),
            'stream',
            true,
            true,
            {
              messageId: result.messageId,
              conversationId: run.conversationId,
            },
          ),
        );

        finalResult = {
          messageId: result.messageId,
          status: 'error',
          isAbort: false,
          isDisconnect: true,
          isError: true,
        };
      }
    }

    await emitDeferredFinish(finalResult);
    return finalResult;
  }

  // Call before any store write: a refused request must leave the thread untouched.
  function isRequestRefused(
    action: 'sendMessage' | 'retry' | 'regenerate',
    conversationId: string | undefined,
  ): boolean {
    const { activeConversationId } = store.state;

    // Without an id, the target is the active conversation, or the new chat when none is active.
    if (conversationId != null && conversationId !== activeConversationId) {
      if (process.env.NODE_ENV !== 'production') {
        const activeDescription =
          activeConversationId == null
            ? 'no conversation is active'
            : `the active conversation is "${activeConversationId}"`;
        warnOnce(
          [
            `MUI X Chat: \`${action}()\` was ignored because it targets conversation "${conversationId}" while ${activeDescription}.`,
            'The runtime only holds the messages of the active thread, so the adapter would receive the messages of another thread and the reply would appear in the wrong one.',
            `Make "${conversationId}" the active conversation first: set the \`activeConversationId\` or \`initialActiveConversationId\` prop, or call \`setActiveConversation()\`.`,
            'See https://mui.com/x/react-chat/resources/hooks/#usechat.',
          ].join('\n'),
        );
      }
      return true;
    }

    if (isFirstPageLoading(store.state)) {
      if (process.env.NODE_ENV !== 'production') {
        warnOnce(
          [
            `MUI X Chat: \`${action}()\` was ignored because the message history of conversation "${activeConversationId}" is still loading.`,
            'The adapter would receive the conversation without its earlier messages, and the loaded page would then replace the new message.',
            "Wait until `historyStatus` from `useChat()` is no longer `'loading'` before sending.",
            'See https://mui.com/x/react-chat/multi-conversation/history-and-pagination/#sending-while-the-history-loads.',
          ].join('\n'),
        );
      }
      return true;
    }

    return false;
  }

  async function sendExistingMessage(
    message: ChatMessage,
    attachments?: ChatDraftAttachment[],
  ): Promise<void> {
    if (isBusy()) {
      return;
    }

    const conversationId = message.conversationId ?? store.state.activeConversationId;
    const nextMessage: ChatMessage = {
      ...message,
      conversationId,
      role: 'user',
      status: 'sending',
    };

    isStarting = true;
    store.addMessage(nextMessage);
    store.setStreaming(true, conversationId);
    store.setError(null);
    store.clearMessageError(nextMessage.id);

    if (attachments && attachments.length > 0) {
      attachmentsByUserMessageId.set(nextMessage.id, attachments);
    } else {
      attachmentsByUserMessageId.delete(nextMessage.id);
    }

    const abortController = new AbortController();
    store.setActiveStreamAbortController(abortController);
    const run = startRun(conversationId, abortController.signal);

    runByUserMessageId.set(nextMessage.id, run);

    // Unique fallback id for this run; used only when the adapter's `start`
    // chunk carries no `messageId` of its own.
    const fallbackMessageId = createLocalId();

    try {
      const stream = await runtimeRef.current.adapter.sendMessage({
        conversationId,
        message: nextMessage,
        messages: getMessages(storeUnknown),
        attachments,
        signal: abortController.signal,
      });

      const result = await processStreamWithReconnect(
        stream,
        run,
        abortController,
        fallbackMessageId,
      );

      if (runByUserMessageId.get(nextMessage.id) !== run) {
        return;
      }

      let status: 'cancelled' | 'error' | 'sent';
      if (result.status === 'cancelled') {
        status = 'cancelled';
      } else if (result.status === 'error') {
        status = 'error';
      } else {
        status = 'sent';
      }
      store.updateMessage(nextMessage.id, { status });

      if (status === 'sent') {
        attachmentsByUserMessageId.delete(nextMessage.id);
        store.clearMessageError(nextMessage.id);
      }

      // A regeneration may have replaced this reply; without a link, `retry` finds replies by position.
      if (result.messageId && !run.isReplaced) {
        assistantMessageIdByUserMessageIdRef.current.set(nextMessage.id, result.messageId);
      }

      if (result.isError && !run.isReplaced && store.state.error) {
        runtimeRef.current.onError?.(store.state.error);
      }
    } catch (error) {
      run.isFinished = true;
      if (runByUserMessageId.get(nextMessage.id) === run) {
        store.updateMessage(nextMessage.id, {
          status: abortController.signal.aborted ? 'cancelled' : 'error',
        });
      }

      if (abortController.signal.aborted) {
        clearStreaming(run);
        return;
      }

      if (store.state.error?.source === 'stream') {
        runtimeRef.current.onError?.(store.state.error);
        return;
      }

      reportError(
        run,
        (() => {
          const runtimeError = createRuntimeError(
            'SEND_ERROR',
            getErrorMessage('Unable to send the message.', error),
            'send',
            true,
            true,
            {
              messageId: nextMessage.id,
              conversationId: run.conversationId,
            },
          );

          store.setMessageError(nextMessage.id, runtimeError);
          return runtimeError;
        })(),
      );
      clearStreaming(run);
    } finally {
      // First: the write below notifies subscribers, and one of them may send or throw.
      endRun(run);
      if (runByUserMessageId.get(nextMessage.id) === run) {
        runByUserMessageId.delete(nextMessage.id);
      }
      if (store.state.activeStreamAbortController === abortController) {
        store.setActiveStreamAbortController(null);
      }
    }
  }

  async function sendMessage(input: UseChatSendMessageInput): Promise<void> {
    if (isRequestRefused('sendMessage', input.conversationId)) {
      return;
    }

    const message: ChatMessage = {
      id: input.id ?? createLocalId(),
      conversationId: input.conversationId ?? store.state.activeConversationId,
      role: 'user',
      parts: input.parts,
      metadata: input.metadata,
      author: input.author,
      createdAt: input.createdAt ?? new Date().toISOString(),
    };

    await sendExistingMessage(message, input.attachments);
  }

  // Returns `null` instead of silently dropping the message when a send is in progress or the request is refused.
  function sendMessageIfIdle(input: UseChatSendMessageInput): Promise<void> | null {
    if (isRequestRefused('sendMessage', input.conversationId)) {
      return null;
    }

    if (isBusy()) {
      return null;
    }

    return sendMessage(input);
  }

  async function retry(messageId: string): Promise<void> {
    const message = store.state.messagesById[messageId];

    if (!message || message.role !== 'user') {
      return;
    }

    if (isRequestRefused('retry', message.conversationId)) {
      return;
    }

    // Hoist the streaming guard above any destructive work so retrying while a
    // stream is in flight is a clean no-op rather than wiping prior assistant
    // messages and then silently bailing inside `sendExistingMessage` (#2).
    if (isBusy()) {
      return;
    }

    const assistantMessageIds = findAssistantMessageIdsForRetry(
      storeUnknown,
      messageId,
      assistantMessageIdByUserMessageIdRef.current,
    );

    removeAssistantMessageIds(
      storeUnknown,
      assistantMessageIds,
      assistantMessageIdByUserMessageIdRef.current,
    );
    pruneAttachmentsByMessageIds(store.state.messageIds);

    await sendExistingMessage(message, attachmentsByUserMessageId.get(messageId));
  }

  async function regenerate(messageId: string): Promise<void> {
    if (isRequestRefused('regenerate', store.state.messagesById[messageId]?.conversationId)) {
      return;
    }

    // Hoist the streaming guard above any destructive work — same as `retry`.
    if (isBusy()) {
      return;
    }

    const resolution = resolveRegenerateAnchor(
      storeUnknown,
      messageId,
      assistantMessageIdByUserMessageIdRef.current,
    );

    if (!resolution) {
      if (process.env.NODE_ENV !== 'production') {
        warnOnce(
          [
            'MUI X Chat: `regenerate()` could not resolve the target message.',
            'The id must reference an assistant reply (or the user message that prompted it); regeneration is skipped, so the UI will not change.',
            'Pass the `message.id` of an assistant message that follows a user message in the active conversation.',
          ].join('\n'),
        );
      }
      return;
    }

    const { anchorUserMessageId, assistantMessageIds } = resolution;
    const anchorMessage = store.state.messagesById[anchorUserMessageId];

    if (!anchorMessage) {
      return;
    }

    // The anchor is found by list position, so it can belong to another conversation than the reply.
    if (isRequestRefused('regenerate', anchorMessage.conversationId)) {
      return;
    }

    const adapter = runtimeRef.current.adapter;

    // Fallback path: no `adapter.regenerate` — remove the resolved run and
    // re-send the anchor user message through the existing send pipeline. This
    // makes `regenerate` work against any adapter; `adapter.regenerate` is an
    // opt-in transport refinement. `sendExistingMessage`'s own postlude provides
    // the `onError` behavior here.
    if (!adapter.regenerate) {
      removeAssistantMessageIds(
        storeUnknown,
        assistantMessageIds,
        assistantMessageIdByUserMessageIdRef.current,
      );
      pruneAttachmentsByMessageIds(store.state.messageIds);

      await sendExistingMessage(anchorMessage, attachmentsByUserMessageId.get(anchorUserMessageId));
      return;
    }

    isStarting = true;

    const conversationId = anchorMessage.conversationId ?? store.state.activeConversationId;

    // Snapshot the assistant-run messages so we can roll back if the adapter
    // call rejects before any output streams (rollback precedent:
    // `addToolApprovalResponse`).
    const removedMessages = assistantMessageIds
      .map((id) => store.state.messagesById[id])
      .filter((message): message is ChatMessage => message != null);
    const originalMessageIds = store.state.messageIds;

    removeAssistantMessageIds(
      storeUnknown,
      assistantMessageIds,
      assistantMessageIdByUserMessageIdRef.current,
    );
    pruneAttachmentsByMessageIds(store.state.messageIds);

    store.setStreaming(true, conversationId);
    store.setError(null);

    const abortController = new AbortController();
    store.setActiveStreamAbortController(abortController);
    const run = startRun(conversationId, abortController.signal);

    // Fresh fallback id: the prior assistant run was just removed above, so a
    // regenerated reply with no adapter-supplied id targets a new message.
    const fallbackMessageId = createLocalId();
    // Set once the stream binds this run's reply (fallback or backend id).
    let replyMessageId: string | undefined;

    try {
      const stream = await adapter.regenerate({
        conversationId,
        messageId,
        message: anchorMessage,
        messages: getMessages(storeUnknown),
        signal: abortController.signal,
      });

      const result = await processStreamWithReconnect(
        stream,
        run,
        abortController,
        fallbackMessageId,
        (id) => {
          replyMessageId = id;
        },
      );

      if (result.messageId && !run.isReplaced) {
        assistantMessageIdByUserMessageIdRef.current.set(anchorUserMessageId, result.messageId);
      }

      // Postlude (mirrors `sendExistingMessage` — `processStreamWithReconnect`
      // never fires `onError` itself): surface mid-stream errors through the
      // public callback. Partial output is kept with the stream-reported status.
      if (result.isError && !run.isReplaced && store.state.error) {
        runtimeRef.current.onError?.(store.state.error);
      }
    } catch (error) {
      run.isFinished = true;
      if (abortController.signal.aborted) {
        clearStreaming(run);
        return;
      }

      if (store.state.error?.source === 'stream') {
        runtimeRef.current.onError?.(store.state.error);
        return;
      }

      // Restore the removed messages (D4) unless this run already added its reply; a later
      // failure (e.g. a throwing onFinish) must not overwrite it. Each goes back after its
      // nearest surviving original predecessor (or before the first survivor).
      const removedById = new Map(removedMessages.map((message) => [message.id, message]));
      const currentMessages = getMessages(storeUnknown);
      // A Map lookup avoids inherited keys (e.g. an id of "constructor") on `messagesById`.
      const currentById = new Map(currentMessages.map((message) => [message.id, message]));
      const hasReply = replyMessageId !== undefined && currentById.has(replyMessageId);
      const liveMessages = currentMessages.filter((message) => !removedById.has(message.id));
      const liveIds = new Set(liveMessages.map((message) => message.id));
      const restoredAfter = new Map<string | undefined, ChatMessage[]>();
      let previousLiveId: string | undefined;
      for (const id of originalMessageIds) {
        const removedMessage = removedById.get(id);
        if (removedMessage) {
          const group = restoredAfter.get(previousLiveId) ?? [];
          const message = currentById.get(id) ?? removedMessage;
          // A kept run moved the user message to its new conversation; keep the reply beside it.
          group.push(
            message.conversationId == null && run.conversationId !== conversationId
              ? { ...message, conversationId: run.conversationId }
              : message,
          );
          restoredAfter.set(previousLiveId, group);
        } else if (liveIds.has(id)) {
          previousLiveId = id;
        }
      }
      // The first survivor in the live order, which may differ from the snapshot order.
      const originalIds = new Set(originalMessageIds);
      const firstSurvivorId = liveMessages.find((message) => originalIds.has(message.id))?.id;
      // No original message survived (e.g. the thread was replaced): leave it untouched.
      if (!hasReply && firstSurvivorId !== undefined) {
        const nextMessages = liveMessages.flatMap((message) => [
          ...(message.id === firstSurvivorId ? (restoredAfter.get(undefined) ?? []) : []),
          message,
          ...(restoredAfter.get(message.id) ?? []),
        ]);
        // By identity, so a restored reply that only changed its conversation is still written.
        if (
          nextMessages.length !== currentMessages.length ||
          nextMessages.some((message, index) => message !== currentMessages[index])
        ) {
          store.setMessages(nextMessages);
        }
      }

      clearStreaming(run);
      reportError(
        run,
        createRuntimeError(
          'REGENERATE_ERROR',
          getErrorMessage('Unable to regenerate the response.', error),
          'send',
          true,
          true,
          {
            messageId,
            conversationId: run.conversationId,
          },
        ),
      );
    } finally {
      endRun(run);
      if (store.state.activeStreamAbortController === abortController) {
        store.setActiveStreamAbortController(null);
      }
    }
  }

  return {
    sendMessage,
    sendMessageIfIdle,
    retry,
    regenerate,
    pruneAttachmentsByMessageIds,
    setUnmounted,
  };
}
