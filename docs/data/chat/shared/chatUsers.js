export const users = {
  me: {
    id: 'you',
    displayName: 'You',
    role: 'user',
  },
  assistant: {
    id: 'assistant',
    displayName: 'MUI Assistant',
    role: 'assistant',
    avatarUrl: 'https://mui.com/static/logo.png',
  },
  alice: {
    id: 'alice',
    displayName: 'Alice Chen',
    role: 'user',
    isOnline: true,
  },
  mira: {
    id: 'mira',
    displayName: 'Mira Patel',
    role: 'user',
    isOnline: true,
  },
  sam: {
    id: 'sam',
    displayName: 'Sam Rivera',
    role: 'user',
    isOnline: true,
  },
  nora: {
    id: 'nora',
    displayName: 'Nora Okafor',
    role: 'user',
  },
  diego: {
    id: 'diego',
    displayName: 'Diego Morales',
    role: 'user',
  },
  maya: {
    id: 'maya',
    displayName: 'Maya Brooks',
    role: 'user',
    isOnline: true,
  },
  customerLena: {
    id: 'customer-lena',
    displayName: 'Lena Ortiz',
    role: 'user',
    isOnline: true,
  },
  supportBot: {
    id: 'support-bot',
    displayName: 'Helpdesk AI',
    role: 'assistant',
    avatarUrl: 'https://mui.com/static/logo.png',
    isOnline: true,
  },
  ragAssistant: {
    id: 'rag-agent',
    displayName: 'Atlas Research Agent',
    role: 'assistant',
    avatarUrl: 'https://mui.com/static/logo.png',
    isOnline: true,
  },
  opsBot: {
    id: 'ops-bot',
    displayName: 'Ops Bot',
    role: 'assistant',
    avatarUrl: 'https://mui.com/static/logo.png',
  },
};

export const demoMembers = Object.values(users);
