import type { ChatConversation } from '@mui/x-chat/headless';
import { users } from './chatUsers';

/**
 * A small but realistic conversation list with mixed read state, used by
 * sidebar / header / list playgrounds.
 */
export const directoryConversations: ChatConversation[] = [
  {
    id: 'styling',
    title: 'Styling questions',
    subtitle: 'Theming MuiChatComposer',
    participants: [users.alice, users.assistant],
    readState: 'unread',
    unreadCount: 3,
    lastMessageAt: '2026-05-03T09:30:00.000Z',
  },
  {
    id: 'rag',
    title: 'RAG with sources',
    subtitle: 'Citations + retrieval',
    participants: [users.me, users.assistant],
    readState: 'read',
    unreadCount: 0,
    lastMessageAt: '2026-05-02T14:02:00.000Z',
  },
  {
    id: 'codereview',
    title: 'Code review',
    subtitle: 'Discussing the codeblock slot',
    participants: [users.me, users.assistant],
    readState: 'read',
    unreadCount: 0,
    lastMessageAt: '2026-05-01T11:15:00.000Z',
  },
  {
    id: 'planning',
    title: 'Planning',
    subtitle: 'Sprint scope & owners',
    participants: [users.me, users.alice],
    readState: 'unread',
    unreadCount: 1,
    lastMessageAt: '2026-05-01T08:42:00.000Z',
  },
];
