---
title: Chat - Core examples
productId: x-chat
packageName: '@mui/x-chat/headless'
githubLabel: 'scope: chat'
---

# Chat - Core examples

<p class="description">Build custom chat UIs with the headless runtime, hooks, selectors, and adapter contract.</p>

These demos stay within the core layer.
They use the runtime, hooks, selectors, callbacks, and adapter contract without relying on the headless components or Material UI primitives.

For background, see the dedicated documentation pages:

- [State and store](/x/react-chat/core/state/) for `ChatProvider` props and controlled/uncontrolled state
- [Hooks](/x/react-chat/core/hooks/) for hook signatures and when-to-use guidance
- [Selectors](/x/react-chat/resources/selectors/) for the selector API and store subscription patterns
- [Adapters](/x/react-chat/core/adapters/) for the adapter interface and backend patterns
- [Streaming](/x/react-chat/behavior/streaming/) for the chunk protocol and stream construction
- [Real-time sync](/x/react-chat/multi-conversation/real-time-sync/) for event types and subscription lifecycle
- [Type augmentation](/x/react-chat/core/types/) for registry interfaces and module augmentation

## Start here

Begin here to learn the minimum surface area:

- [Minimal core chat](/x/react-chat/core/#mental-model) for the smallest working `ChatProvider` + `useChat()` setup
- [Controlled state](/x/react-chat/core/state/) for the array-first controlled model pattern
- [Selector-driven thread](/x/react-chat/resources/selectors/#why-normalization-matters) for row-level subscriptions with selector hooks

## Runtime demos

These demos exercise the runtime hooks and adapter contract for typical chat features:

- [Composer](/x/react-chat/core/hooks/#usechatcomposer) covers `useChatComposer()`, attachments, preview URLs, and IME-safe submit
- [Message parts](/x/react-chat/core/examples/message-parts/) shows how to render reasoning, sources, files, and `data-*` parts with plain React
- [Real-time](/x/react-chat/backend/real-time-adapters/#consuming-realtime-state) covers provider-owned subscriptions, typing, presence, and read-state updates
- [Real-time thread sync](/x/react-chat/core/examples/realtime-thread-sync/) covers real-time add, update, and remove events for conversations and messages

## Advanced extension points

For low-level store access, see:

- [Advanced store access](/x/react-chat/resources/selectors/#using-selectors-with-usechatstore) covers `useChatStore()`, `chatSelectors`, and low-level selector subscriptions

## API

- [ChatRoot](/x/api/chat/chat-root/)
