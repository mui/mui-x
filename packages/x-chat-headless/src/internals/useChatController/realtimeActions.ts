import type * as React from 'react';
import type { ChatStore } from '../../store';
import type { ChatRealtimeEvent } from '../../types/chat-realtime';
import { markConversationsSeen } from './sendMessageActions';
import type { InFlightRun } from './sendMessageActions';
import { applyPresenceUpdate, applyReadUpdate } from './useChatControllerHelpers';

export function createRealtimeActions(params: {
  store: ChatStore<unknown>;
  stopStreaming: () => void;
  inFlightRunRef: React.MutableRefObject<InFlightRun | null>;
  conversationNavigationRequestIdRef: React.MutableRefObject<number>;
  conversationLoadRequestIdRef: React.RefObject<number>;
}) {
  const {
    store,
    stopStreaming,
    inFlightRunRef,
    conversationNavigationRequestIdRef,
    conversationLoadRequestIdRef,
  } = params;

  function handleRealtimeEvent(event: ChatRealtimeEvent): void {
    switch (event.type) {
      case 'message-added':
        store.addMessage(event.message);
        return;
      case 'message-updated':
        if (store.state.messagesById[event.message.id]) {
          store.updateMessage(event.message.id, event.message);
        } else {
          store.addMessage(event.message);
        }
        return;
      case 'message-removed':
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
        store.removeConversation(event.conversationId);

        if (store.state.activeConversationId === event.conversationId) {
          // Pending history requests of the removed conversation must not land in a later thread.
          conversationLoadRequestIdRef.current += 1;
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
