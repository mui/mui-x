import * as React from 'react';
import { ChatProvider } from '@mui/x-chat/headless';
import type {
  ChatAdapter,
  ChatConversation,
  ChatMessage,
  ChatUser,
} from '@mui/x-chat/headless';
import { demoMembers, users } from './chatUsers';

/**
 * No-op adapter — every playground uses it because we never actually send.
 * Returns an empty stream so submit handlers don't blow up if invoked.
 */
export const noopAdapter: ChatAdapter = {
  async sendMessage() {
    return new ReadableStream({
      start(controller) {
        controller.close();
      },
    });
  },
};

export interface ScopedChatProps {
  conversations: ChatConversation[];
  messages?: ChatMessage[];
  activeConversationId?: string;
  members?: ChatUser[];
  currentUser?: ChatUser;
  adapter?: ChatAdapter;
  children: React.ReactNode;
}

/**
 * Builds a stable cache key from the conversations + messages so we can re-mount
 * the provider when the seed data identity changes. This avoids the
 * "changing the default … state of an uncontrolled ChatProvider" warning that
 * fires when sliders / toggles regenerate the `initial…` arrays after mount.
 */
function deriveSeedKey(
  conversations: ChatConversation[],
  messages: ChatMessage[],
  activeConversationId: string | undefined,
  currentUser: ChatUser,
  members: ChatUser[],
) {
  const memberKey = members
    .map((member) => `${member.id}|${member.displayName ?? ''}|${member.role ?? ''}`)
    .join('::');
  const convoKey = conversations
    .map(
      (c) =>
        `${c.id}|${c.unreadCount ?? 0}|${c.readState ?? ''}|${c.title ?? ''}|${c.subtitle ?? ''}|${c.lastMessageAt ?? ''}`,
    )
    .join('::');
  // Hash every text part fully (including timestamps + status) so that toggles
  // which mutate fixture timestamps still bust the key and re-mount the provider.
  const messageKey = messages
    .map(
      (m) =>
        `${m.id}|${m.role}|${m.status ?? ''}|${m.createdAt ?? ''}|${m.author?.id ?? ''}|${m.parts
          .map((p) => {
            if (p.type === 'text' || p.type === 'reasoning') {
              return `${p.type}:${p.text}:${p.state ?? ''}`;
            }
            try {
              return JSON.stringify(p);
            } catch {
              return p.type;
            }
          })
          .join('§')}`,
    )
    .join('::');
  return `${activeConversationId ?? ''}~~${currentUser.id}~~${memberKey}~~${convoKey}~~${messageKey}`;
}

/**
 * Spins up a fresh ChatProvider for one playground card so per-card state
 * stays isolated.
 *
 * The provider remounts (via `key`) when the seed data identity changes —
 * playgrounds that regenerate their fixtures from sliders / toggles rely on
 * this so the new arrays land as fresh `initial…` props instead of triggering
 * the uncontrolled-state warning.
 */
export function ScopedChat({
  conversations,
  messages = [],
  activeConversationId,
  members,
  currentUser = users.me,
  adapter = noopAdapter,
  children,
}: ScopedChatProps) {
  const resolvedMembers = members ?? demoMembers;
  const seedKey = React.useMemo(
    () =>
      deriveSeedKey(
        conversations,
        messages,
        activeConversationId,
        currentUser,
        resolvedMembers,
      ),
    [conversations, messages, activeConversationId, currentUser, resolvedMembers],
  );
  return (
    <ChatProvider
      key={seedKey}
      adapter={adapter}
      currentUser={currentUser}
      members={resolvedMembers}
      initialConversations={conversations}
      initialMessages={messages}
      initialActiveConversationId={activeConversationId ?? conversations[0]?.id}
    >
      {children}
    </ChatProvider>
  );
}
