import * as React from 'react';
import { ChatDensityProvider, ChatVariantProvider, useChatStore } from '@mui/x-chat/headless';
import type { ChatDensity, ChatErrorCode, ChatVariant } from '@mui/x-chat/headless';

export { noopAdapter, ScopedChat } from 'docs/data/chat/shared/ScopedChat';
export type { ScopedChatProps } from 'docs/data/chat/shared/ScopedChat';

/**
 * Lifts variant/density into context so components without explicit props
 * pick them up the same way ChatBox sets them.
 */
export function ChatChrome({
  variant,
  density,
  children,
}: {
  variant: ChatVariant;
  density: ChatDensity;
  children: React.ReactNode;
}) {
  return (
    <ChatVariantProvider variant={variant}>
      <ChatDensityProvider density={density}>{children}</ChatDensityProvider>
    </ChatVariantProvider>
  );
}

interface MessageErrorEffectProps {
  messageId: string;
  enabled: boolean;
  errorCode?: ChatErrorCode;
  errorMessage?: string;
  retryable?: boolean;
}

/**
 * Toggles a message-level error inside the store. Used by the error playground.
 */
export function MessageErrorEffect({
  messageId,
  enabled,
  errorCode = 'SEND_ERROR',
  errorMessage = 'Could not reach the chat server.',
  retryable = true,
}: MessageErrorEffectProps) {
  const store = useChatStore();
  React.useEffect(() => {
    if (enabled) {
      store.setMessageError(messageId, {
        code: errorCode,
        source: 'send',
        message: errorMessage,
        recoverable: true,
        retryable,
      });
    } else {
      store.setMessageError(messageId, null);
    }
    return () => {
      store.setMessageError(messageId, null);
    };
  }, [store, messageId, enabled, errorCode, errorMessage, retryable]);
  return null;
}

interface TypingEffectProps {
  conversationId: string;
  userIds: string[];
}

/**
 * Marks a list of users as typing in the active conversation. Used by the
 * typing-indicator playground.
 */
export function TypingEffect({ conversationId, userIds }: TypingEffectProps) {
  const store = useChatStore();
  React.useEffect(() => {
    userIds.forEach((id) => store.setTypingUser(conversationId, id, true));
    return () => {
      userIds.forEach((id) => store.setTypingUser(conversationId, id, false));
    };
  }, [store, conversationId, userIds]);
  return null;
}
