import * as React from 'react';
import { createRenderer, fireEvent, screen, waitFor } from '@mui/internal-test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChatAdapter } from '../adapters/chatAdapter';
import type { ChatMessage } from '../types/chat-entities';
import { ChatRoot } from '../chat/ChatRoot';
import { MessageListRoot } from './MessageListRoot';
import type { MessageListRootHandle, MessageListRootProps } from './MessageListRoot';
import { useMessageListContext } from './internals/MessageListContext';
import { useMessageIds } from '../hooks/useMessage';

const { render } = createRenderer();
const isJSDOM = /jsdom/.test(window.navigator.userAgent);

function waitForTwoFrames() {
  return new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(resolve));
  });
}

function createAdapter(overrides: Partial<ChatAdapter> = {}): ChatAdapter {
  return {
    async sendMessage() {
      return new ReadableStream({
        start(controller) {
          controller.close();
        },
      });
    },
    ...overrides,
  };
}

function createMessage(id: string, role: ChatMessage['role'], text = id): ChatMessage {
  return {
    id,
    role,
    parts: [{ type: 'text', text }],
  };
}

function DefaultRenderItem({ id }: { id: string }) {
  return <div data-testid={`message-${id}`}>{id}</div>;
}

const CustomRoot = React.forwardRef(function CustomRoot(
  props: React.PropsWithChildren<MessageListRootProps> & {
    ownerState?: {
      messageCount: number;
      isAtBottom: boolean;
    };
  },
  ref: React.Ref<HTMLDivElement>,
) {
  const {
    children,
    ownerState,
    getItemKey,
    items,
    overlay,
    onReachTop,
    onReachBottom,
    renderItem,
    slotProps,
    slots,
    estimatedItemSize,
    ...other
  } = props;
  void getItemKey;
  void items;
  void overlay;
  void onReachTop;
  void onReachBottom;
  void renderItem;
  void slotProps;
  void slots;
  void estimatedItemSize;

  return (
    <section
      data-bottom={String(ownerState?.isAtBottom)}
      data-message-count={String(ownerState?.messageCount)}
      data-testid="custom-message-list-root"
      ref={ref}
      {...other}
    >
      {children}
    </section>
  );
});

function BottomStateIndicator() {
  const { isAtBottom } = useMessageListContext();

  return <div data-testid="message-list-bottom-state">{String(isAtBottom)}</div>;
}

function UnseenCountIndicator() {
  const { unseenMessageCount } = useMessageListContext();

  return <div data-testid="message-list-unseen-count">{String(unseenMessageCount)}</div>;
}

const RootWithBottomState = React.forwardRef(function RootWithBottomState(
  props: React.PropsWithChildren<MessageListRootProps> & {
    ownerState?: {
      messageCount: number;
      isAtBottom: boolean;
    };
  },
  ref: React.Ref<HTMLDivElement>,
) {
  const {
    children,
    ownerState,
    getItemKey,
    items,
    overlay,
    onReachTop,
    onReachBottom,
    renderItem,
    slotProps,
    slots,
    estimatedItemSize,
    ...other
  } = props;
  void getItemKey;
  void items;
  void overlay;
  void onReachTop;
  void onReachBottom;
  void ownerState;
  void renderItem;
  void slotProps;
  void slots;
  void estimatedItemSize;

  return (
    <div ref={ref} {...other}>
      {children}
      <BottomStateIndicator />
      <UnseenCountIndicator />
    </div>
  );
});

function StreamingMessageList(props: {
  onReachBottom?: MessageListRootProps['onReachBottom'];
  growBy?: number;
  endStreamOnGrow?: boolean;
  scrollBehavior?: React.CSSProperties['scrollBehavior'];
}) {
  const { onReachBottom, growBy = 40, endStreamOnGrow = false, scrollBehavior } = props;
  const [growCount, setGrowCount] = React.useState(0);
  const [messages, setMessages] = React.useState<ChatMessage[]>([
    createMessage('m1', 'assistant'),
    createMessage('m2', 'assistant'),
    createMessage('m3', 'assistant'),
    createMessage('m4', 'assistant'),
    { ...createMessage('m-streaming', 'assistant'), status: 'streaming' },
  ]);

  return (
    <ChatRoot adapter={createAdapter()} messages={messages}>
      <button
        onClick={() => {
          setGrowCount((previous) => previous + 1);
          // Mutate the streaming message so the prop reference changes, like a real word-by-word stream.
          setMessages((previous) =>
            previous.map((message) =>
              message.id === 'm-streaming'
                ? {
                    ...message,
                    parts: [{ type: 'text', text: `grown-${growCount + 1}` }],
                    status: endStreamOnGrow ? 'sent' : message.status,
                  }
                : message,
            ),
          );
        }}
        type="button"
      >
        grow streaming row
      </button>
      <button
        onClick={() => {
          // No message change, like an image loading, so only the ResizeObserver follows it.
          setGrowCount((previous) => previous + 1);
        }}
        type="button"
      >
        resize streaming row
      </button>
      <button
        onClick={() => {
          setMessages((previous) =>
            previous.map((message) =>
              message.id === 'm-streaming' ? { ...message, status: 'sent' } : message,
            ),
          );
        }}
        type="button"
      >
        end stream
      </button>
      <MessageListRoot
        autoScroll={{ buffer: 60 }}
        estimatedItemSize={40}
        onReachBottom={onReachBottom}
        renderItem={({ id }) => (
          <div
            data-testid={`message-${id}`}
            style={{
              boxSizing: 'border-box',
              height: id === 'm-streaming' ? 40 + growCount * growBy : 40,
            }}
          >
            {id}
          </div>
        )}
        style={{ height: 160, overflowY: 'auto', scrollBehavior }}
      />
    </ChatRoot>
  );
}

async function waitForFrames(count: number) {
  for (let frame = 0; frame < count; frame += 1) {
    // eslint-disable-next-line no-await-in-loop
    await new Promise((resolve) => {
      requestAnimationFrame(resolve);
    });
  }
}

function ControlledMessageList(props: {
  slots?: MessageListRootProps['slots'];
  autoScroll?: MessageListRootProps['autoScroll'];
  onReachBottom?: MessageListRootProps['onReachBottom'];
}) {
  const { slots, autoScroll = { buffer: 10 }, onReachBottom } = props;
  const [messages, setMessages] = React.useState([
    createMessage('m1', 'assistant'),
    createMessage('m2', 'assistant'),
    createMessage('m3', 'assistant'),
    createMessage('m4', 'assistant'),
    createMessage('m5', 'assistant'),
    createMessage('m6', 'assistant'),
  ]);

  return (
    <ChatRoot adapter={createAdapter()} messages={messages}>
      <button
        onClick={() => {
          setMessages((previous) => [
            createMessage('m-1', 'assistant'),
            createMessage('m0', 'assistant'),
            ...previous,
          ]);
        }}
        type="button"
      >
        prepend
      </button>
      <button
        onClick={() => {
          setMessages((previous) => [
            ...previous,
            createMessage(`m${previous.length + 1}`, 'assistant'),
          ]);
        }}
        type="button"
      >
        append assistant
      </button>
      <button
        onClick={() => {
          setMessages((previous) => [
            ...previous,
            createMessage(`m${previous.length + 1}`, 'user'),
          ]);
        }}
        type="button"
      >
        append user
      </button>
      <button
        onClick={() => {
          setMessages((previous) =>
            previous.map((message, index) =>
              index === 0
                ? {
                    ...message,
                    metadata: {
                      expanded: true,
                    },
                  }
                : message,
            ),
          );
        }}
        type="button"
      >
        expand first
      </button>
      <MessageListRoot
        autoScroll={autoScroll}
        estimatedItemSize={40}
        onReachBottom={onReachBottom}
        renderItem={({ id }) => {
          const message = messages.find((item) => item.id === id)!;
          const expanded = Boolean(
            message.metadata && 'expanded' in message.metadata && message.metadata.expanded,
          );

          return (
            <div
              data-testid={`message-${id}`}
              style={{
                boxSizing: 'border-box',
                height: expanded ? 120 : 40,
              }}
            >
              {id}
            </div>
          );
        }}
        slots={slots}
        style={{ height: 160, overflowY: 'auto' }}
      />
    </ChatRoot>
  );
}

function createHistoryListMessages() {
  return vi.fn(async ({ cursor }: { cursor?: string }) =>
    cursor == null
      ? {
          messages: [createMessage('m2', 'assistant'), createMessage('m3', 'assistant')],
          cursor: 'cursor-1',
          hasMore: true,
        }
      : { messages: [createMessage('m1', 'assistant')], cursor: undefined, hasMore: false },
  );
}

function ReturnToTop() {
  // Runs in the mount commit, after the list's layout effects, so the browser coalesces both scrolls.
  React.useLayoutEffect(() => {
    document.querySelector<HTMLElement>('[role="log"]')!.scrollTop = 0;
  }, []);
  return null;
}

function HistoryList(props: {
  onReachTop: MessageListRootProps['onReachTop'];
  returnToTopOnMount?: boolean;
}) {
  const { onReachTop, returnToTopOnMount } = props;
  const ids = useMessageIds();

  if (ids.length === 0) {
    return null;
  }

  // 80px of rows in a 60px viewport: the bottom (scrollTop 20) is inside the 40px top zone.
  return (
    <React.Fragment>
      <MessageListRoot
        estimatedItemSize={40}
        onReachTop={onReachTop}
        renderItem={({ id }) => (
          <div data-testid={`message-${id}`} style={{ boxSizing: 'border-box', height: 40 }}>
            {id}
          </div>
        )}
        style={{ height: 60, overflowY: 'auto' }}
      />
      {returnToTopOnMount ? <ReturnToTop /> : null}
    </React.Fragment>
  );
}

function HistoryListMountedWhenLoaded(props: {
  listMessages: ChatAdapter['listMessages'];
  onReachTop: MessageListRootProps['onReachTop'];
  returnToTopOnMount?: boolean;
}) {
  const { listMessages, ...other } = props;

  return (
    <ChatRoot adapter={createAdapter({ listMessages })} initialActiveConversationId="c1">
      <HistoryList {...other} />
    </ChatRoot>
  );
}

const conversationAMessages = [
  createMessage('a1', 'assistant'),
  createMessage('a2', 'assistant'),
  createMessage('a3', 'assistant'),
  createMessage('a4', 'assistant'),
  createMessage('a5', 'assistant'),
  createMessage('a6', 'assistant'),
];

const conversationBMessages = [
  createMessage('b1', 'assistant'),
  createMessage('b2', 'assistant'),
  createMessage('b3', 'assistant'),
  createMessage('b4', 'assistant'),
  createMessage('b5', 'assistant'),
];

function SwitchableConversationList(props: {
  onReachBottom: MessageListRootProps['onReachBottom'];
  autoScroll?: MessageListRootProps['autoScroll'];
  switchedAutoScroll?: MessageListRootProps['autoScroll'];
}) {
  const { onReachBottom, autoScroll = { buffer: 10 }, switchedAutoScroll = autoScroll } = props;
  const [messages, setMessages] = React.useState(conversationAMessages);

  return (
    <ChatRoot adapter={createAdapter()} messages={messages}>
      <button onClick={() => setMessages(conversationBMessages)} type="button">
        switch conversation
      </button>
      <MessageListRoot
        autoScroll={messages === conversationAMessages ? autoScroll : switchedAutoScroll}
        estimatedItemSize={40}
        // Explicit items so the item set and `autoScroll` change in the same commit.
        items={messages.map((message) => message.id)}
        onReachBottom={onReachBottom}
        renderItem={({ id }) => (
          <div data-testid={`message-${id}`} style={{ boxSizing: 'border-box', height: 40 }}>
            {id}
          </div>
        )}
        style={{ height: 160, overflowY: 'auto' }}
      />
    </ChatRoot>
  );
}

describe('MessageListRoot', () => {
  // Base UI's ScrollArea performs internal state updates on mount that trigger
  // React "not wrapped in act()" warnings in JSDOM.
  let consoleErrorSpy: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation((...args: any[]) => {
      if (typeof args[0] === 'string' && args[0].includes('not wrapped in act')) {
        return;
      }
      // eslint-disable-next-line no-console
      console.info(...args);
    });
  });
  afterEach(() => {
    consoleErrorSpy.mockRestore();
  });

  it('defaults items from useMessageIds when no items prop is provided', () => {
    render(
      <ChatRoot
        adapter={createAdapter()}
        initialMessages={[createMessage('m1', 'assistant'), createMessage('m2', 'user')]}
      >
        <MessageListRoot renderItem={({ id }) => <DefaultRenderItem id={id} />} />
      </ChatRoot>,
    );

    expect(screen.getByRole('log')).to.have.attribute('aria-live', 'polite');
    expect(screen.getByTestId('message-m1')).to.have.text('m1');
    expect(screen.getByTestId('message-m2')).to.have.text('m2');
  });

  it('supports custom item order and passes ownerState to a custom messageList slot', () => {
    render(
      <ChatRoot
        adapter={createAdapter()}
        initialMessages={[createMessage('m1', 'assistant'), createMessage('m2', 'user')]}
      >
        <MessageListRoot
          items={['m2', 'm1']}
          renderItem={({ id }) => <DefaultRenderItem id={id} />}
          slots={{ messageList: CustomRoot }}
          style={{ overflowY: 'auto' }}
        />
      </ChatRoot>,
    );

    const customRoot = screen.getByTestId('custom-message-list-root');

    expect(customRoot).to.have.attribute('data-message-count', '2');
    expect(screen.getAllByTestId(/message-m[12]/).map((node) => node.textContent)).to.deep.equal([
      'm2',
      'm1',
    ]);
  });

  it.skipIf(!isJSDOM)('exposes an imperative scrollToBottom handle', () => {
    const handleRef = React.createRef<MessageListRootHandle>();

    render(
      <ChatRoot adapter={createAdapter()} initialMessages={[createMessage('m1', 'assistant')]}>
        <MessageListRoot
          ref={handleRef}
          renderItem={({ id }) => <DefaultRenderItem id={id} />}
          style={{ overflowY: 'auto' }}
        />
      </ChatRoot>,
    );

    const log = screen.getByRole('log');
    Object.defineProperty(log, 'clientHeight', {
      configurable: true,
      value: 200,
    });
    Object.defineProperty(log, 'scrollHeight', {
      configurable: true,
      value: 640,
    });
    const scrollTo = vi.fn(({ top }: { top: number }) => {
      log.scrollTop = top;
    });
    Object.defineProperty(log, 'scrollTo', {
      configurable: true,
      value: scrollTo,
    });
    log.scrollTop = 0;

    handleRef.current!.scrollToBottom();

    expect(scrollTo).toHaveBeenCalledWith({
      behavior: 'auto',
      top: 640,
    });
    expect(log.scrollTop).toBe(640);

    handleRef.current!.scrollToBottom({ behavior: 'smooth' });

    expect(scrollTo).toHaveBeenLastCalledWith({
      behavior: 'smooth',
      top: 640,
    });
  });

  it('renders overlay content in the dedicated messageListOverlay slot', () => {
    render(
      <ChatRoot
        adapter={createAdapter()}
        initialMessages={[createMessage('m1', 'assistant'), createMessage('m2', 'user')]}
      >
        <MessageListRoot
          overlay={<div data-testid="message-list-overlay">Overlay</div>}
          renderItem={({ id }) => <DefaultRenderItem id={id} />}
        />
      </ChatRoot>,
    );

    expect(screen.getByTestId('message-list-overlay')).to.have.text('Overlay');
  });

  it('fires onReachTop and loads more history when the list reaches the top edge', async () => {
    const onReachTop = vi.fn();
    const adapter = createAdapter({
      listMessages: vi.fn(async ({ cursor }) => {
        if (cursor == null) {
          return {
            messages: [createMessage('m3', 'assistant'), createMessage('m4', 'assistant')],
            cursor: 'cursor-1',
            hasMore: true,
          };
        }

        if (cursor === 'cursor-1') {
          return {
            messages: [createMessage('m2', 'assistant')],
            cursor: 'cursor-2',
            hasMore: true,
          };
        }

        return {
          messages: [createMessage('m1', 'assistant')],
          cursor: undefined,
          hasMore: false,
        };
      }),
    });

    render(
      <ChatRoot adapter={adapter} initialActiveConversationId="c1">
        <MessageListRoot
          onReachTop={onReachTop}
          renderItem={({ id }) => <DefaultRenderItem id={id} />}
          style={{ overflowY: 'auto' }}
        />
      </ChatRoot>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('message-m4')).toBeVisible();
    });

    const log = screen.getByRole('log');
    log.scrollTop = 0;
    fireEvent.scroll(log);

    await waitFor(() => {
      expect(screen.getByTestId('message-m2')).toBeVisible();
    });

    expect(onReachTop).toHaveBeenCalledTimes(1);

    log.scrollTop = 200;
    fireEvent.scroll(log);
    log.scrollTop = 0;
    fireEvent.scroll(log);

    await waitFor(() => {
      expect(screen.getByTestId('message-m1')).toBeVisible();
    });

    expect(onReachTop).toHaveBeenCalledTimes(2);
  });

  it.skipIf(isJSDOM)('scrolls to the newest message when mounted with messages', async () => {
    const onReachBottom = vi.fn();
    render(
      <ControlledMessageList
        slots={{ messageList: RootWithBottomState }}
        onReachBottom={onReachBottom}
      />,
    );
    const log = screen.getByRole('log');

    expect(log.scrollHeight).toBe(240);
    expect(log.scrollTop).toBe(log.scrollHeight - log.clientHeight);
    // Let the async scroll event from the mount scroll be handled.
    await waitForTwoFrames();
    expect(onReachBottom).toHaveBeenCalledTimes(0);
    expect(screen.getByTestId('message-list-bottom-state')).to.have.text('true');
  });

  it.skipIf(isJSDOM)(
    'does not load history from the mount scroll when it lands in the top zone',
    async () => {
      const onReachTop = vi.fn();
      const listMessages = createHistoryListMessages();
      render(<HistoryListMountedWhenLoaded listMessages={listMessages} onReachTop={onReachTop} />);
      const log = await screen.findByRole('log');

      expect(log.scrollTop).toBe(20);
      await waitForTwoFrames();
      expect(onReachTop).toHaveBeenCalledTimes(0);
      expect(listMessages).not.toHaveBeenCalledWith(
        expect.objectContaining({ cursor: 'cursor-1' }),
      );

      // A real scroll to the top still loads history.
      log.scrollTop = 0;

      await waitFor(() => {
        expect(screen.getByTestId('message-m1')).toBeVisible();
      });
      expect(onReachTop).toHaveBeenCalledTimes(1);
    },
  );

  it.skipIf(isJSDOM)(
    'loads history when the user returns to the top before the mount scroll event',
    async () => {
      const onReachTop = vi.fn();
      render(
        <HistoryListMountedWhenLoaded
          listMessages={createHistoryListMessages()}
          onReachTop={onReachTop}
          returnToTopOnMount
        />,
      );

      await waitFor(() => {
        expect(screen.getByTestId('message-m1')).toBeVisible();
      });
      expect(onReachTop).toHaveBeenCalledTimes(1);
    },
  );

  it.skipIf(isJSDOM)('does not scroll on mount when autoScroll is disabled', async () => {
    render(<ControlledMessageList autoScroll={false} />);
    const log = screen.getByRole('log');

    expect(log.scrollHeight).toBe(240);
    expect(log.scrollTop).toBe(0);
  });

  it.skipIf(isJSDOM)('preserves the viewport anchor when history is prepended', async () => {
    render(<ControlledMessageList />);
    const log = screen.getByRole('log');

    await waitFor(() => {
      expect(log.scrollHeight).toBeGreaterThan(160);
    });

    log.scrollTop = 80;
    fireEvent.scroll(log);

    fireEvent.click(screen.getByRole('button', { name: 'prepend' }));

    await waitFor(() => {
      expect(log.scrollTop).toBe(160);
    });
  });

  describe('viewport resize', () => {
    // 240px of rows in a 160px viewport; shrinking by 40px mimics the typing indicator mounting below the list.
    it.skipIf(isJSDOM)('stays pinned to the bottom when the viewport shrinks', async () => {
      const onReachBottom = vi.fn();
      render(<ControlledMessageList onReachBottom={onReachBottom} />);
      const log = screen.getByRole('log');
      await waitForTwoFrames();

      log.style.height = '120px';

      await waitFor(() => {
        expect(log.scrollTop).toBe(120);
      });
      await waitForTwoFrames();
      expect(onReachBottom).toHaveBeenCalledTimes(0);
    });

    it.skipIf(isJSDOM)('does not re-pin when autoScroll is disabled', async () => {
      render(<ControlledMessageList autoScroll={false} />);
      const log = screen.getByRole('log');
      log.scrollTop = 80;
      await waitForTwoFrames();

      log.style.height = '120px';
      await waitForTwoFrames();

      expect(log.scrollTop).toBe(80);
    });

    it.skipIf(isJSDOM)('keeps the scroll position when scrolled up', async () => {
      render(<ControlledMessageList />);
      const log = screen.getByRole('log');
      await waitForTwoFrames();
      log.scrollTop = 40;
      await waitForTwoFrames();
      log.style.height = '120px';
      await waitForTwoFrames();

      expect(log.scrollTop).toBe(40);
    });

    it.skipIf(isJSDOM)(
      'keeps the scroll position and unseen count when the list is hidden and shown again',
      async () => {
        render(<ControlledMessageList slots={{ messageList: RootWithBottomState }} />);
        const log = screen.getByRole('log');
        await waitForTwoFrames();
        log.scrollTop = 40;
        await waitForTwoFrames();
        fireEvent.click(screen.getByRole('button', { name: 'append assistant' }));
        await waitFor(() => {
          expect(screen.getByTestId('message-list-unseen-count')).to.have.text('1');
        });
        await waitForTwoFrames();

        log.parentElement!.style.display = 'none';
        await waitForTwoFrames();
        await waitForTwoFrames();
        log.parentElement!.style.display = '';
        await waitForTwoFrames();
        await waitForTwoFrames();

        expect(log.scrollTop).toBe(40);
        expect(screen.getByTestId('message-list-unseen-count')).to.have.text('1');
      },
    );

    it.skipIf(isJSDOM)(
      'stays pinned when history is prepended in the same frame the viewport shrinks',
      async () => {
        render(<ControlledMessageList />);
        const log = screen.getByRole('log');
        await waitForTwoFrames();

        log.style.height = '120px';
        fireEvent.click(screen.getByRole('button', { name: 'prepend' }));
        await waitForTwoFrames();

        expect(log.scrollTop).toBe(200);
      },
    );

    it.skipIf(isJSDOM)(
      'does not load history when re-pinning or clamping in the top zone',
      async () => {
        const onReachTop = vi.fn();
        const listMessages = createHistoryListMessages();
        render(
          <HistoryListMountedWhenLoaded listMessages={listMessages} onReachTop={onReachTop} />,
        );
        const log = await screen.findByRole('log');
        await waitForTwoFrames();

        // Re-pins from scrollTop 20 to 30, still inside the 40px top zone.
        log.style.height = '50px';
        await waitFor(() => {
          expect(log.scrollTop).toBe(30);
        });
        await waitForTwoFrames();

        expect(onReachTop).toHaveBeenCalledTimes(0);
        expect(listMessages).not.toHaveBeenCalledWith(
          expect.objectContaining({ cursor: 'cursor-1' }),
        );

        // The last message getting shorter clamps the offset to 25, which emits a scroll event.
        const rows = log.querySelectorAll<HTMLElement>('[data-testid^="message-"]');
        rows[rows.length - 1].style.height = '35px';
        await waitForTwoFrames();
        expect(log.scrollTop).toBe(25);

        // Growing back in two steps clamps the offset to 20, then 15.
        log.style.height = '55px';
        await waitForTwoFrames();
        log.style.height = '60px';
        await waitForTwoFrames();
        await waitForTwoFrames();

        expect(log.scrollTop).toBe(15);
        expect(onReachTop).toHaveBeenCalledTimes(0);
      },
    );

    it.skipIf(isJSDOM)(
      'loads history when the reader scrolls to the top after scrolling away from a re-pin and back',
      async () => {
        const onReachTop = vi.fn();
        const listMessages = createHistoryListMessages();
        render(
          <HistoryListMountedWhenLoaded listMessages={listMessages} onReachTop={onReachTop} />,
        );
        const log = await screen.findByRole('log');
        await waitForTwoFrames();
        log.style.height = '30px';
        await waitFor(() => {
          expect(log.scrollTop).toBe(50);
        });
        await waitForTwoFrames();
        log.scrollTop = 45;
        await waitForTwoFrames();
        log.scrollTop = 50;
        await waitForTwoFrames();
        expect(onReachTop).toHaveBeenCalledTimes(0);

        // The list now fits exactly, so this scroll is the reader's only chance to load history.
        await new Promise<void>((resolve) => {
          requestAnimationFrame(() => {
            log.scrollTop = 0;
            log.style.height = '80px';
            resolve();
          });
        });
        await waitForTwoFrames();

        expect(onReachTop).toHaveBeenCalledTimes(1);
      },
    );

    it.skipIf(isJSDOM)(
      'does not load history when a clamped re-pin misses the rounded maximum offset',
      async () => {
        const onReachTop = vi.fn();
        const listMessages = createHistoryListMessages();
        render(
          <HistoryListMountedWhenLoaded listMessages={listMessages} onReachTop={onReachTop} />,
        );
        const log = await screen.findByRole('log');
        await waitForTwoFrames();
        log.style.height = '50px';
        await waitFor(() => {
          expect(log.scrollTop).toBe(30);
        });
        await waitForTwoFrames();

        // Under CSS zoom the integer `scrollHeight` can exceed the real one by more than a pixel.
        Object.defineProperty(log, 'scrollHeight', { configurable: true, get: () => 81.7 });
        log.style.height = '60px';
        await waitForTwoFrames();
        await waitForTwoFrames();

        expect(log.scrollTop).toBe(20);
        expect(onReachTop).toHaveBeenCalledTimes(0);
      },
    );

    async function renderZoomedHistoryList(zoom: string, lastRowHeight?: string) {
      const onReachTop = vi.fn();
      const listMessages = createHistoryListMessages();
      render(<HistoryListMountedWhenLoaded listMessages={listMessages} onReachTop={onReachTop} />);
      const log = await screen.findByRole('log');
      await waitForTwoFrames();
      if (lastRowHeight) {
        const rows = log.querySelectorAll<HTMLElement>('[data-testid^="message-"]');
        rows[rows.length - 1].style.height = lastRowHeight;
        await waitForTwoFrames();
      }
      log.style.zoom = zoom;
      log.style.height = '50px';
      await waitForTwoFrames();
      return { log, onReachTop };
    }

    it.skipIf(isJSDOM)(
      'does not load history when a clamp leaves the rounded maximum unchanged',
      async () => {
        const { log, onReachTop } = await renderZoomedHistoryList('1.1');
        expect(log.scrollTop).toBe(30);

        log.style.height = '50.5px';
        await waitForTwoFrames();
        await waitForTwoFrames();

        expect(onReachTop).toHaveBeenCalledTimes(0);
        expect(log.scrollTop).toBeLessThan(30);
        expect(log.scrollHeight - log.clientHeight).toBe(30);
      },
    );

    it.skipIf(isJSDOM)(
      'does not load history when a zoomed-out clamp ends two pixels above the rounded maximum',
      async () => {
        const { log, onReachTop } = await renderZoomedHistoryList('0.75', '40.5px');
        const repinnedScrollTop = log.scrollTop;

        log.style.height = '51.375px';
        await waitForTwoFrames();
        await waitForTwoFrames();

        expect(onReachTop).toHaveBeenCalledTimes(0);
        expect(log.scrollTop).toBeLessThan(repinnedScrollTop);
        expect(log.scrollHeight - log.clientHeight - log.scrollTop).toBeGreaterThanOrEqual(2);
      },
    );

    // 80px of rows in a 60px viewport, pinned at 20. None of these offsets is a browser clamp
    // of a re-pin: at 79px the bottom is 1, at 80px the list stops scrolling, at 50px it is 30.
    it.skipIf(isJSDOM).each([
      ['to the top as the viewport grows', 0, '79px'],
      ['to the top as the viewport grows to fit the content', 0, '80px'],
      ['to the top as the viewport shrinks', 0, '50px'],
      ['to the new bottom as the viewport shrinks', 30, '50px'],
    ])('loads history when the reader scrolls %s', async (_, scrollTop, height) => {
      const onReachTop = vi.fn();
      const listMessages = createHistoryListMessages();
      render(<HistoryListMountedWhenLoaded listMessages={listMessages} onReachTop={onReachTop} />);
      const log = await screen.findByRole('log');
      await waitForTwoFrames();
      await waitForTwoFrames();

      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => {
          log.style.height = height;
          log.scrollTop = scrollTop;
          resolve();
        });
      });
      await waitForTwoFrames();

      expect(onReachTop).toHaveBeenCalledTimes(1);
    });

    it.skipIf(isJSDOM).each([
      ['the list is hidden and shown again', undefined],
      ['the autoScroll buffer changes while hidden', 100],
    ])('keeps the scroll position inside the bottom buffer when %s', async (_, nextBuffer) => {
      const view = render(<ControlledMessageList autoScroll={{ buffer: 150 }} />);
      const log = screen.getByRole('log');
      await waitForTwoFrames();
      log.scrollTop = 40;
      await waitForTwoFrames();

      log.parentElement!.style.display = 'none';
      await waitForTwoFrames();
      if (nextBuffer != null) {
        view.setProps({ autoScroll: { buffer: nextBuffer } });
      }
      log.parentElement!.style.display = '';
      await waitForTwoFrames();
      await waitForTwoFrames();

      expect(log.scrollTop).toBe(40);
    });

    it.skipIf(isJSDOM)(
      'does not fire onReachBottom when the conversation switches while hidden',
      async () => {
        const onReachBottom = vi.fn();
        render(<SwitchableConversationList onReachBottom={onReachBottom} />);
        const log = screen.getByRole('log');
        await waitForTwoFrames();
        log.scrollTop = 45;
        await waitForTwoFrames();

        log.parentElement!.style.display = 'none';
        await waitForTwoFrames();
        fireEvent.click(screen.getByRole('button', { name: 'switch conversation' }));
        log.parentElement!.style.display = '';
        await waitForTwoFrames();
        await waitForTwoFrames();

        expect(onReachBottom).toHaveBeenCalledTimes(0);
      },
    );

    it.skipIf(isJSDOM)(
      'keeps the scroll position when a message arrives in the same frame the viewport shrinks',
      async () => {
        render(<ControlledMessageList />);
        const log = screen.getByRole('log');
        await waitForTwoFrames();
        log.scrollTop = 40;
        await waitForTwoFrames();

        log.style.height = '120px';
        fireEvent.click(screen.getByRole('button', { name: 'append assistant' }));
        await waitForTwoFrames();
        await waitForTwoFrames();

        expect(log.scrollTop).toBe(40);
      },
    );

    it.skipIf(isJSDOM)(
      'does not undo a scroll away from the bottom made in the same frame the viewport shrinks',
      async () => {
        render(<ControlledMessageList />);
        const log = screen.getByRole('log');
        // Drain the mount's row-resize frames, which would refresh the bottom state.
        await waitForTwoFrames();
        await waitForTwoFrames();

        // Both land before the observer runs and before the scroll event updates the bottom state.
        await new Promise<void>((resolve) => {
          requestAnimationFrame(() => {
            log.scrollTop = 40;
            log.style.height = '120px';
            resolve();
          });
        });
        await waitForTwoFrames();

        expect(log.scrollTop).toBe(40);
      },
    );

    it.skipIf(isJSDOM)(
      'does not follow a message that grows in the same frame the viewport shrinks',
      async () => {
        render(<ControlledMessageList autoScroll={{ buffer: 150 }} />);
        const log = screen.getByRole('log');
        await waitForTwoFrames();
        await waitForTwoFrames();
        expect(log.scrollTop).toBe(80);

        // The growth fits inside the bottom buffer.
        screen.getByTestId('message-m6').style.height = '180px';
        log.style.height = '159px';
        await waitForTwoFrames();
        await waitForTwoFrames();

        // The start of the grown message stays in view.
        expect(log.scrollTop).toBe(80);
      },
    );

    it.skipIf(isJSDOM)('does not scroll when the autoScroll buffer changes', async () => {
      const view = render(<ControlledMessageList />);
      const log = screen.getByRole('log');
      await waitForTwoFrames();
      log.scrollTop = 40;
      await waitForTwoFrames();

      // The reader is now inside the bottom zone, but the viewport kept its size.
      view.setProps({ autoScroll: { buffer: 50 } });
      await waitForTwoFrames();

      expect(log.scrollTop).toBe(40);
    });
  });

  it.skipIf(isJSDOM)('auto-scrolls on append when already near the bottom', async () => {
    render(<ControlledMessageList />);
    const log = screen.getByRole('log');

    await waitFor(() => {
      expect(log.scrollHeight).toBeGreaterThan(160);
    });

    log.scrollTop = 75;
    fireEvent.scroll(log);

    fireEvent.click(screen.getByRole('button', { name: 'append assistant' }));

    await waitFor(() => {
      expect(log.scrollTop).toBe(120);
    });
  });

  it.skipIf(isJSDOM)('auto-scrolls on user append even when away from the bottom', async () => {
    render(<ControlledMessageList />);
    const log = screen.getByRole('log');

    await waitFor(() => {
      expect(log.scrollHeight).toBeGreaterThan(160);
    });

    log.scrollTop = 0;
    fireEvent.scroll(log);

    fireEvent.click(screen.getByRole('button', { name: 'append user' }));

    await waitFor(() => {
      expect(log.scrollTop).toBe(120);
    });
  });

  it.skipIf(isJSDOM)(
    'does not auto-scroll for assistant appends when away from the bottom',
    async () => {
      render(<ControlledMessageList />);
      const log = screen.getByRole('log');

      await waitFor(() => {
        expect(log.scrollHeight).toBeGreaterThan(160);
      });

      log.scrollTop = 0;
      fireEvent.scroll(log);

      fireEvent.click(screen.getByRole('button', { name: 'append assistant' }));

      await waitFor(() => {
        expect(log.scrollTop).toBe(0);
      });
    },
  );

  it.skipIf(isJSDOM)(
    'tracks unseen appended messages while away from the bottom and resets at the bottom',
    async () => {
      render(<ControlledMessageList slots={{ messageList: RootWithBottomState }} />);

      const log = screen.getByRole('log');

      await waitFor(() => {
        expect(log.scrollHeight).toBeGreaterThan(160);
      });

      log.scrollTop = 0;
      fireEvent.scroll(log);

      fireEvent.click(screen.getByRole('button', { name: 'append assistant' }));

      await waitFor(() => {
        expect(screen.getByTestId('message-list-unseen-count')).to.have.text('1');
      });

      log.scrollTop = log.scrollHeight;
      fireEvent.scroll(log);

      await waitFor(() => {
        expect(screen.getByTestId('message-list-unseen-count')).to.have.text('0');
      });
    },
  );

  it.skipIf(isJSDOM)('restores the anchor when a row above the viewport grows', async () => {
    render(<ControlledMessageList />);
    const log = screen.getByRole('log');

    await waitFor(() => {
      expect(log.scrollHeight).toBeGreaterThan(160);
    });

    log.scrollTop = 80;
    fireEvent.scroll(log);

    fireEvent.click(screen.getByRole('button', { name: 'expand first' }));

    await waitFor(() => {
      expect(log.scrollTop).toBe(160);
    });
  });

  it.skipIf(isJSDOM)('auto-scrolls when a streaming row grows in place', async () => {
    render(<StreamingMessageList />);
    const log = screen.getByRole('log');

    await waitFor(() => {
      expect(log.scrollHeight).toBeGreaterThan(160);
    });

    log.scrollTop = log.scrollHeight - log.clientHeight;
    fireEvent.scroll(log);

    fireEvent.click(screen.getByRole('button', { name: 'grow streaming row' }));

    await waitFor(() => {
      expect(log.scrollTop).toBe(log.scrollHeight - log.clientHeight);
      expect(log.scrollHeight).toBe(240);
    });
  });

  it.skipIf(isJSDOM)(
    'auto-scrolls when a streaming row grows in place under React.StrictMode',
    async () => {
      // Regression: in StrictMode the initial effect runs mount → cleanup →
      // mount, which previously left `isMountedRef.current` stuck at false
      // because the effect body never restored it. That made
      // `scheduleResizeRestore` bail before calling `scrollToBottom`, so
      // streaming wraps no longer followed the bottom (visible in the Captions
      // demo).
      render(
        <React.StrictMode>
          <StreamingMessageList />
        </React.StrictMode>,
      );
      const log = screen.getByRole('log');

      await waitFor(() => {
        expect(log.scrollHeight).toBeGreaterThan(160);
      });

      log.scrollTop = log.scrollHeight - log.clientHeight;
      fireEvent.scroll(log);

      fireEvent.click(screen.getByRole('button', { name: 'resize streaming row' }));

      await waitFor(() => {
        expect(log.scrollTop).toBe(log.scrollHeight - log.clientHeight);
        expect(log.scrollHeight).toBe(240);
      });
    },
  );

  it.skipIf(isJSDOM)(
    'auto-scrolls when a streaming row grows by more than the buffer at once',
    async () => {
      render(<StreamingMessageList growBy={200} />);
      const log = screen.getByRole('log');

      await waitFor(() => {
        expect(log.scrollHeight).toBeGreaterThan(160);
      });

      log.scrollTop = log.scrollHeight - log.clientHeight;
      fireEvent.scroll(log);

      fireEvent.click(screen.getByRole('button', { name: 'grow streaming row' }));

      await waitFor(() => {
        expect(log.scrollHeight).toBe(400);
        expect(log.scrollTop).toBe(log.scrollHeight - log.clientHeight);
      });
    },
  );

  it.skipIf(isJSDOM)('auto-scrolls when the last chunk lands as the stream ends', async () => {
    render(<StreamingMessageList endStreamOnGrow />);
    const log = screen.getByRole('log');

    await waitFor(() => {
      expect(log.scrollHeight).toBeGreaterThan(160);
    });

    log.scrollTop = log.scrollHeight - log.clientHeight;
    fireEvent.scroll(log);

    fireEvent.click(screen.getByRole('button', { name: 'grow streaming row' }));

    await waitFor(() => {
      expect(log.scrollHeight).toBe(240);
      expect(log.scrollTop).toBe(log.scrollHeight - log.clientHeight);
    });
  });

  it.skipIf(isJSDOM)(
    'auto-scrolls when a streaming row grows without a message change',
    async () => {
      render(<StreamingMessageList />);
      const log = screen.getByRole('log');

      await waitFor(() => {
        expect(log.scrollHeight).toBeGreaterThan(160);
      });

      log.scrollTop = log.scrollHeight - log.clientHeight;
      fireEvent.scroll(log);

      fireEvent.click(screen.getByRole('button', { name: 'resize streaming row' }));

      await waitFor(() => {
        expect(log.scrollHeight).toBe(240);
        expect(log.scrollTop).toBe(log.scrollHeight - log.clientHeight);
      });
    },
  );

  it.skipIf(isJSDOM)(
    'does not follow streamed growth after a scroll whose event is still pending',
    async () => {
      render(<StreamingMessageList />);
      const log = screen.getByRole('log');
      const growButton = screen.getByRole('button', { name: 'grow streaming row' });

      await waitFor(() => {
        expect(log.scrollHeight).toBeGreaterThan(160);
      });

      log.scrollTop = log.scrollHeight - log.clientHeight;
      fireEvent.scroll(log);
      fireEvent.click(growButton);
      await waitFor(() => {
        expect(log.scrollTop).toBe(80);
      });
      fireEvent.click(growButton);
      await waitFor(() => {
        expect(log.scrollTop).toBe(120);
      });

      log.scrollTop = 20;
      fireEvent.click(growButton);
      await waitForFrames(5);

      expect(log.scrollHeight).toBe(320);
      expect(log.scrollTop).toBe(20);
    },
  );

  it.skipIf(isJSDOM)(
    'keeps a reader inside the buffer in place when the stream ends without growing',
    async () => {
      render(<StreamingMessageList />);
      const log = screen.getByRole('log');

      await waitFor(() => {
        expect(log.scrollHeight).toBeGreaterThan(160);
      });

      log.scrollTop = log.scrollHeight - log.clientHeight - 30;
      fireEvent.scroll(log);

      fireEvent.click(screen.getByRole('button', { name: 'end stream' }));
      await waitForFrames(5);

      expect(log.scrollTop).toBe(10);
    },
  );

  it.skipIf(isJSDOM)('follows consecutive streamed chunks with smooth scrolling', async () => {
    render(<StreamingMessageList growBy={200} scrollBehavior="smooth" />);
    const log = screen.getByRole('log');
    const growButton = screen.getByRole('button', { name: 'grow streaming row' });

    expect(log.scrollTop).toBe(40);

    fireEvent.click(growButton);
    fireEvent.click(growButton);

    await waitFor(() => {
      expect(log.scrollHeight).toBe(600);
      expect(log.scrollTop).toBe(440);
    });
  });

  it.skipIf(isJSDOM)('updates the internal bottom state as the user scrolls', async () => {
    render(
      <ChatRoot
        adapter={createAdapter()}
        initialMessages={[
          createMessage('m1', 'assistant'),
          createMessage('m2', 'assistant'),
          createMessage('m3', 'assistant'),
          createMessage('m4', 'assistant'),
          createMessage('m5', 'assistant'),
          createMessage('m6', 'assistant'),
        ]}
      >
        <MessageListRoot
          autoScroll={{ buffer: 10 }}
          estimatedItemSize={40}
          renderItem={({ id }) => (
            <div data-testid={`message-${id}`} style={{ boxSizing: 'border-box', height: 40 }}>
              {id}
            </div>
          )}
          slots={{ messageList: RootWithBottomState }}
          style={{ height: 160, overflowY: 'auto' }}
        />
      </ChatRoot>,
    );

    const log = screen.getByRole('log');

    await waitFor(() => {
      expect(log.scrollHeight).toBeGreaterThan(160);
    });

    log.scrollTop = log.scrollHeight;
    fireEvent.scroll(log);

    await waitFor(() => {
      expect(screen.getByTestId('message-list-bottom-state')).to.have.text('true');
    });

    log.scrollTop = 0;
    fireEvent.scroll(log);

    await waitFor(() => {
      expect(screen.getByTestId('message-list-bottom-state')).to.have.text('false');
    });
  });

  describe('onReachBottom', () => {
    it.skipIf(isJSDOM)(
      'fires once when entering the bottom zone and again on re-entry',
      async () => {
        const onReachBottom = vi.fn();
        render(<ControlledMessageList onReachBottom={onReachBottom} />);
        const log = screen.getByRole('log');

        await waitFor(() => {
          expect(log.scrollHeight).toBeGreaterThan(160);
        });

        log.scrollTop = 0;
        fireEvent.scroll(log);

        expect(onReachBottom).toHaveBeenCalledTimes(0);

        log.scrollTop = log.scrollHeight;
        fireEvent.scroll(log);

        expect(onReachBottom).toHaveBeenCalledTimes(1);

        // Additional scrolls inside the zone do not re-fire.
        log.scrollTop = log.scrollHeight - log.clientHeight - 5;
        fireEvent.scroll(log);
        fireEvent.scroll(log);

        expect(onReachBottom).toHaveBeenCalledTimes(1);

        // Leaving the zone does not fire; re-entering fires again.
        log.scrollTop = 0;
        fireEvent.scroll(log);

        expect(onReachBottom).toHaveBeenCalledTimes(1);

        log.scrollTop = log.scrollHeight;
        fireEvent.scroll(log);

        expect(onReachBottom).toHaveBeenCalledTimes(2);
      },
    );

    it.skipIf(isJSDOM)('respects the configured autoScroll buffer threshold', async () => {
      const onReachBottom = vi.fn();
      render(<ControlledMessageList onReachBottom={onReachBottom} />);
      const log = screen.getByRole('log');

      await waitFor(() => {
        expect(log.scrollHeight).toBeGreaterThan(160);
      });

      log.scrollTop = 0;
      fireEvent.scroll(log);

      // ~30px away from the bottom: outside the 10px buffer.
      log.scrollTop = log.scrollHeight - log.clientHeight - 30;
      fireEvent.scroll(log);

      expect(onReachBottom).toHaveBeenCalledTimes(0);

      // 10px away: inside the buffer.
      log.scrollTop = log.scrollHeight - log.clientHeight - 10;
      fireEvent.scroll(log);

      expect(onReachBottom).toHaveBeenCalledTimes(1);
    });

    it.skipIf(isJSDOM)('uses the default 150px auto-scroll buffer as the bottom zone', async () => {
      const onReachBottom = vi.fn();
      render(
        <ChatRoot
          adapter={createAdapter()}
          initialMessages={Array.from({ length: 10 }, (_, index) =>
            createMessage(`m${index + 1}`, 'assistant'),
          )}
        >
          <MessageListRoot
            estimatedItemSize={40}
            onReachBottom={onReachBottom}
            renderItem={({ id }) => (
              <div data-testid={`message-${id}`} style={{ boxSizing: 'border-box', height: 40 }}>
                {id}
              </div>
            )}
            style={{ height: 160, overflowY: 'auto' }}
          />
        </ChatRoot>,
      );
      const log = screen.getByRole('log');

      await waitFor(() => {
        expect(log.scrollHeight).toBeGreaterThan(160);
      });

      log.scrollTop = 0;
      fireEvent.scroll(log);

      // 160px away from the bottom: outside the default 150px buffer.
      log.scrollTop = log.scrollHeight - log.clientHeight - 160;
      fireEvent.scroll(log);

      expect(onReachBottom).toHaveBeenCalledTimes(0);

      // 100px away: inside the default buffer.
      log.scrollTop = log.scrollHeight - log.clientHeight - 100;
      fireEvent.scroll(log);

      expect(onReachBottom).toHaveBeenCalledTimes(1);
    });

    it.skipIf(isJSDOM)(
      'falls back to estimatedItemSize as the bottom zone when autoScroll is disabled',
      async () => {
        const onReachBottom = vi.fn();
        render(<ControlledMessageList autoScroll={false} onReachBottom={onReachBottom} />);
        const log = screen.getByRole('log');

        await waitFor(() => {
          expect(log.scrollHeight).toBeGreaterThan(160);
        });

        log.scrollTop = 0;
        fireEvent.scroll(log);

        // 45px away from the bottom: outside the 40px estimatedItemSize zone.
        log.scrollTop = log.scrollHeight - log.clientHeight - 45;
        fireEvent.scroll(log);

        expect(onReachBottom).toHaveBeenCalledTimes(0);

        // 35px away: inside the zone.
        log.scrollTop = log.scrollHeight - log.clientHeight - 35;
        fireEvent.scroll(log);

        expect(onReachBottom).toHaveBeenCalledTimes(1);
      },
    );

    it.skipIf(isJSDOM)(
      'does not fire while pinned at the bottom during streaming growth',
      async () => {
        const onReachBottom = vi.fn();
        render(<StreamingMessageList onReachBottom={onReachBottom} />);
        const log = screen.getByRole('log');

        await waitFor(() => {
          expect(log.scrollHeight).toBeGreaterThan(160);
        });

        log.scrollTop = log.scrollHeight - log.clientHeight;
        fireEvent.scroll(log);

        const growButton = screen.getByRole('button', { name: 'grow streaming row' });

        fireEvent.click(growButton);
        await waitFor(() => {
          expect(log.scrollHeight).toBe(240);
          expect(log.scrollTop).toBe(log.scrollHeight - log.clientHeight);
        });

        fireEvent.click(growButton);
        await waitFor(() => {
          expect(log.scrollHeight).toBe(280);
          expect(log.scrollTop).toBe(log.scrollHeight - log.clientHeight);
        });

        fireEvent.click(growButton);
        await waitFor(() => {
          expect(log.scrollHeight).toBe(320);
          expect(log.scrollTop).toBe(log.scrollHeight - log.clientHeight);
        });

        expect(onReachBottom).toHaveBeenCalledTimes(0);
      },
    );

    it.skipIf(isJSDOM)(
      'does not fire when messages are appended while pinned at the bottom',
      async () => {
        const onReachBottom = vi.fn();
        render(<ControlledMessageList onReachBottom={onReachBottom} />);
        const log = screen.getByRole('log');

        await waitFor(() => {
          expect(log.scrollHeight).toBeGreaterThan(160);
        });

        expect(onReachBottom).toHaveBeenCalledTimes(0);

        // Appends while pinned keep the list at the bottom: `true → true`, no fire.
        fireEvent.click(screen.getByRole('button', { name: 'append assistant' }));
        await waitFor(() => {
          expect(log.scrollTop).toBe(120);
        });

        fireEvent.click(screen.getByRole('button', { name: 'append assistant' }));
        await waitFor(() => {
          expect(log.scrollTop).toBe(160);
        });

        expect(onReachBottom).toHaveBeenCalledTimes(0);
      },
    );

    it.skipIf(isJSDOM)('fires on programmatic scrollToBottom from away', async () => {
      const onReachBottom = vi.fn();
      const handleRef = React.createRef<MessageListRootHandle>();
      render(
        <ChatRoot
          adapter={createAdapter()}
          initialMessages={Array.from({ length: 6 }, (_, index) =>
            createMessage(`m${index + 1}`, 'assistant'),
          )}
        >
          <MessageListRoot
            autoScroll={{ buffer: 10 }}
            estimatedItemSize={40}
            onReachBottom={onReachBottom}
            ref={handleRef}
            renderItem={({ id }) => (
              <div data-testid={`message-${id}`} style={{ boxSizing: 'border-box', height: 40 }}>
                {id}
              </div>
            )}
            style={{ height: 160, overflowY: 'auto' }}
          />
        </ChatRoot>,
      );
      const log = screen.getByRole('log');

      await waitFor(() => {
        expect(log.scrollHeight).toBeGreaterThan(160);
      });

      log.scrollTop = 0;
      fireEvent.scroll(log);

      expect(onReachBottom).toHaveBeenCalledTimes(0);

      handleRef.current!.scrollToBottom();

      expect(onReachBottom).toHaveBeenCalledTimes(1);
    });

    it.skipIf(isJSDOM)('fires when a user message forces a scroll from away', async () => {
      const onReachBottom = vi.fn();
      render(<ControlledMessageList onReachBottom={onReachBottom} />);
      const log = screen.getByRole('log');

      await waitFor(() => {
        expect(log.scrollHeight).toBeGreaterThan(160);
      });

      log.scrollTop = 0;
      fireEvent.scroll(log);

      expect(onReachBottom).toHaveBeenCalledTimes(0);

      fireEvent.click(screen.getByRole('button', { name: 'append user' }));

      await waitFor(() => {
        expect(log.scrollTop).toBe(120);
      });

      expect(onReachBottom).toHaveBeenCalledTimes(1);
    });

    it.skipIf(isJSDOM)(
      'does not fire on conversation switch and keeps the latch working afterwards',
      async () => {
        const onReachBottom = vi.fn();
        render(<SwitchableConversationList onReachBottom={onReachBottom} />);
        const log = screen.getByRole('log');

        await waitFor(() => {
          expect(log.scrollHeight).toBe(240);
        });

        // Scroll away from the bottom of conversation A (at-bottom: false).
        log.scrollTop = 45;
        fireEvent.scroll(log);

        expect(onReachBottom).toHaveBeenCalledTimes(0);

        // Switching to the shorter conversation B clamps the viewport into the
        // bottom zone (scrollTop 45 → 40, 0px from the bottom). The latch is
        // re-seeded silently — no fire.
        fireEvent.click(screen.getByRole('button', { name: 'switch conversation' }));

        await waitFor(() => {
          expect(screen.getByTestId('message-b5')).toBeVisible();
          expect(log.scrollHeight).toBe(200);
        });

        expect(onReachBottom).toHaveBeenCalledTimes(0);

        // Later real entries into the zone still fire.
        log.scrollTop = 0;
        fireEvent.scroll(log);

        expect(onReachBottom).toHaveBeenCalledTimes(0);

        log.scrollTop = log.scrollHeight;
        fireEvent.scroll(log);

        expect(onReachBottom).toHaveBeenCalledTimes(1);
      },
    );

    it.skipIf(isJSDOM)(
      'does not fire on a conversation switch that also enables autoScroll',
      async () => {
        const onReachBottom = vi.fn();
        // Same effective buffer (40) on both sides, so only `autoScrollEnabled` changes.
        render(
          <SwitchableConversationList
            autoScroll={false}
            switchedAutoScroll={{ buffer: 40 }}
            onReachBottom={onReachBottom}
          />,
        );
        const log = screen.getByRole('log');

        await waitFor(() => {
          expect(log.scrollHeight).toBe(240);
        });
        expect(log.scrollTop).toBe(0);

        // Conversation B is 200px tall, so scrollTop 0 lands inside the 40px bottom zone.
        fireEvent.click(screen.getByRole('button', { name: 'switch conversation' }));

        await waitFor(() => {
          expect(log.scrollHeight).toBe(200);
        });

        expect(onReachBottom).toHaveBeenCalledTimes(0);
      },
    );

    it('does not fire on mount', () => {
      const onReachBottom = vi.fn();
      render(
        <ChatRoot adapter={createAdapter()} initialMessages={[createMessage('m1', 'assistant')]}>
          <MessageListRoot
            onReachBottom={onReachBottom}
            renderItem={({ id }) => <DefaultRenderItem id={id} />}
            style={{ overflowY: 'auto' }}
          />
        </ChatRoot>,
      );

      expect(onReachBottom).toHaveBeenCalledTimes(0);
    });
  });
});
