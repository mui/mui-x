export const users = {
  me: {
    id: 'you',
    displayName: 'You',
    role: 'user' as const,
  },
  assistant: {
    id: 'assistant',
    displayName: 'MUI Assistant',
    role: 'assistant' as const,
    avatarUrl: 'https://mui.com/static/logo.png',
  },
  alice: {
    id: 'alice',
    displayName: 'Alice Chen',
    role: 'user' as const,
    isOnline: true,
  },
  mira: {
    id: 'mira',
    displayName: 'Mira Patel',
    role: 'user' as const,
    isOnline: true,
  },
  sam: {
    id: 'sam',
    displayName: 'Sam Rivera',
    role: 'user' as const,
    isOnline: true,
  },
  nora: {
    id: 'nora',
    displayName: 'Nora Okafor',
    role: 'user' as const,
  },
  diego: {
    id: 'diego',
    displayName: 'Diego Morales',
    role: 'user' as const,
  },
  maya: {
    id: 'maya',
    displayName: 'Maya Brooks',
    role: 'user' as const,
    isOnline: true,
  },
  customerLena: {
    id: 'customer-lena',
    displayName: 'Lena Ortiz',
    role: 'user' as const,
    isOnline: true,
  },
  supportBot: {
    id: 'support-bot',
    displayName: 'Helpdesk AI',
    role: 'assistant' as const,
    avatarUrl: 'https://mui.com/static/logo.png',
    isOnline: true,
  },
  ragAssistant: {
    id: 'rag-agent',
    displayName: 'Atlas Research Agent',
    role: 'assistant' as const,
    avatarUrl: 'https://mui.com/static/logo.png',
    isOnline: true,
  },
  opsBot: {
    id: 'ops-bot',
    displayName: 'Ops Bot',
    role: 'assistant' as const,
    avatarUrl: 'https://mui.com/static/logo.png',
  },
};

export type DemoUser = (typeof users)[keyof typeof users];

export const demoMembers: DemoUser[] = Object.values(users);
