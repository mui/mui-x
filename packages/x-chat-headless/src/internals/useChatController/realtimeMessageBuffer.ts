import type { ChatMessage } from '../../types/chat-entities';

// Enough to rebuild the recent tail of a thread the user is not viewing, while
// keeping memory bounded when a busy conversation streams events for a long time.
export const REALTIME_MESSAGE_BUFFER_LIMIT = 50;
export const REALTIME_CONVERSATION_BUFFER_LIMIT = 50;

/**
 * Holds realtime messages for conversations other than the active one,
 * until that conversation is loaded.
 */
export function createRealtimeMessageBuffer() {
  const byConversation = new Map<string, Map<string, ChatMessage>>();

  // `message-updated` merges like `updateMessage`; `message-added` replaces like `addMessage`.
  function add(conversationId: string, message: ChatMessage, isUpdate: boolean) {
    const messages = byConversation.get(conversationId) ?? new Map<string, ChatMessage>();
    // Move the conversation to the end even when an existing message changes.
    byConversation.delete(conversationId);
    byConversation.set(conversationId, messages);
    if (byConversation.size > REALTIME_CONVERSATION_BUFFER_LIMIT) {
      const oldestId = byConversation.keys().next().value;
      if (oldestId !== undefined) {
        byConversation.delete(oldestId);
      }
    }

    const existing = messages.get(message.id);

    // Updating a key keeps its position, so only a new message can exceed the limit.
    // Always a new object: `updateIfPresent` tells its own write from a later one by identity.
    const copy = isUpdate && existing ? { ...existing, ...message } : { ...message };
    messages.set(message.id, copy);
    if (messages.size > REALTIME_MESSAGE_BUFFER_LIMIT) {
      const oldestId = messages.keys().next().value;
      if (oldestId !== undefined) {
        messages.delete(oldestId);
      }
    }
    return copy;
  }

  // Snapshot the keys because add moves a matching conversation to the end.
  function getConversationIds(conversationId: string | undefined) {
    return conversationId != null ? [conversationId] : Array.from(byConversation.keys());
  }

  // Keeps a buffered copy in step with an event applied to the store instead.
  function updateIfPresent(message: ChatMessage, isUpdate: boolean) {
    const updated: [string, ChatMessage][] = [];
    for (const id of getConversationIds(message.conversationId)) {
      if (byConversation.get(id)?.has(message.id)) {
        updated.push([id, add(id, message, isUpdate)]);
      }
    }

    if (updated.length === 0) {
      return undefined;
    }

    return (activeConversationId: string | undefined) => {
      for (const [id, copy] of updated) {
        // A synchronous listener can open the conversation or buffer a newer event.
        if (id !== activeConversationId && byConversation.get(id)?.get(message.id) === copy) {
          remove(message.id, id);
        }
      }
    };
  }

  function remove(messageId: string, conversationId: string | undefined) {
    for (const id of getConversationIds(conversationId)) {
      const messages = byConversation.get(id);

      if (messages?.delete(messageId) && messages.size === 0) {
        byConversation.delete(id);
      }
    }
  }

  function clear(conversationId: string) {
    byConversation.delete(conversationId);
  }

  /**
   * Returns `messages` with the conversation's buffered messages applied, then clears them.
   * When the page contains a held message, the page's copy wins.
   * A missing message is appended in arrival order, like `addMessage`, only when `messages` is
   * the whole conversation. Otherwise it may be older than the page, and loading older history
   * brings it.
   */
  function flush(conversationId: string, messages: ChatMessage[], hasMore: boolean): ChatMessage[] {
    const buffered = byConversation.get(conversationId);
    byConversation.delete(conversationId);

    if (!buffered || hasMore) {
      return messages;
    }

    messages.forEach((message) => buffered.delete(message.id));

    return buffered.size > 0 ? [...messages, ...buffered.values()] : messages;
  }

  return { add, updateIfPresent, remove, clear, flush };
}

export type RealtimeMessageBuffer = ReturnType<typeof createRealtimeMessageBuffer>;

/** The buffer of the adapter whose subscription fills it. */
export interface AdapterRealtimeMessageBuffer {
  adapter: object;
  buffer: RealtimeMessageBuffer;
}
