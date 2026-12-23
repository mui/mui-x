import type * as React from 'react';
import type { ChatStore } from '../../store';
import type { ChatRealtimeEvent } from '../../types/chat-realtime';
import type { RealtimeMessageBuffer } from './realtimeMessageBuffer';
import { markConversationsSeen } from './sendMessageActions';
import type { InFlightRun } from './sendMessageActions';
import { applyPresenceUpdate, applyReadUpdate } from './useChatControllerHelpers';

export function createRealtimeActions(params: {
  store: ChatStore<unknown>;
  stopStreaming: () => void;
  inFlightRunRef: React.MutableRefObject<InFlightRun | null>;
  conversationNavigationRequestIdRef: React.MutableRefObject<number>;
  realtimeMessageBuffer: RealtimeMessageBuffer;
}) {
  const {
    store,
    stopStreaming,
    inFlightRunRef,
    conversationNavigationRequestIdRef,
    realtimeMessageBuffer,
  } = params;

  function handleRealtimeEvent(event: ChatRealtimeEvent): void {
    switch (event.type) {
      case 'message-added':
      case 'message-updated': {
        const { message } = event;
        const isUpdate = event.type === 'message-updated';
        const isStored = Boolean(store.state.messagesById[message.id]);
        const { activeConversationId } = store.state;

        // A message for another conversation stays out of the visible thread; stored ones are
        // applied whatever their conversation.
        if (
          !isStored &&
          activeConversationId != null &&
          message.conversationId != null &&
          message.conversationId !== activeConversationId
        ) {
          // A controlled thread is owned by the parent, so nothing is replayed into it.
          if (store.parameters.messages === undefined) {
            realtimeMessageBuffer.add(message.conversationId, message, isUpdate);
          }
          return;
        }
        // Before the store write: its change callback may open the conversation and replay the buffer.
        realtimeMessageBuffer.updateIfPresent(message, isUpdate);
        if (isStored && isUpdate) {
          store.updateMessage(message.id, message);
        } else {
          store.addMessage(message);
        }
        // Once synchronous listeners have run, a visible copy could be deleted locally.
        if (activeConversationId == null && message.conversationId != null) {
          realtimeMessageBuffer.remove(message.id, message.conversationId);
        }
        return;
      }
      case 'message-removed':
        realtimeMessageBuffer.remove(event.messageId, event.conversationId);
        store.removeMessage(event.messageId);
        return;
      case 'conversation-added':
        store.addConversation(event.conversation);
        return;
      case 'conversation-updated':
        if (store.state.conversationIds.includes(event.conversation.id)) {
          store.updateConversation(event.conversation.id, event.conversation);
        } else {
          // An update names an existing conversation, so a stream in flight cannot belong to it.
          markConversationsSeen(inFlightRunRef.current, [event.conversation.id], false);
          store.addConversation(event.conversation);
        }
        return;
      case 'conversation-removed':
        realtimeMessageBuffer.clear(event.conversationId);
        store.removeConversation(event.conversationId);

        if (store.state.activeConversationId === event.conversationId) {
          conversationNavigationRequestIdRef.current += 1;
          if (store.state.isStreaming) {
            stopStreaming();
          }
          store.setActiveConversation(undefined);
          store.resetMessages();
        }
        return;
      case 'presence':
        applyPresenceUpdate(store, event);
        return;
      case 'read':
        applyReadUpdate(store, event);
        return;
      case 'typing':
        store.setTypingUser(event.conversationId, event.userId, event.isTyping);
        return;
      default:
    }
  }

  return { handleRealtimeEvent };
}
