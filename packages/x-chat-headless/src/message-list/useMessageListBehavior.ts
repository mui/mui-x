'use client';
import * as React from 'react';
import type { ChatMessage } from '../types/chat-entities';
import type { MessageListRootOwnerState } from './messageList.types';

type ScrollAnchor = {
  id: string;
  offsetFromBottom: number;
};

type ChangeKind = 'none' | 'append' | 'prepend' | 'other';

function arraysEqual(left: string[], right: string[]) {
  if (left.length !== right.length) {
    return false;
  }

  return left.every((value, index) => value === right[index]);
}

function startsWithSequence(values: string[], prefix: string[]) {
  if (prefix.length > values.length) {
    return false;
  }

  return prefix.every((value, index) => values[index] === value);
}

function endsWithSequence(values: string[], suffix: string[]) {
  if (suffix.length > values.length) {
    return false;
  }

  const offset = values.length - suffix.length;

  return suffix.every((value, index) => values[offset + index] === value);
}

function classifyItemChange(previous: string[], next: string[]): ChangeKind {
  if (arraysEqual(previous, next)) {
    return 'none';
  }

  if (next.length > previous.length && startsWithSequence(next, previous)) {
    return 'append';
  }

  if (next.length > previous.length && endsWithSequence(next, previous)) {
    return 'prepend';
  }

  return 'other';
}

function isScrollableToBottom(
  root: HTMLElement | null,
  threshold: number,
  viewportHeight = root?.clientHeight,
) {
  if (!root || viewportHeight == null) {
    return true;
  }

  return root.scrollHeight - viewportHeight - root.scrollTop <= threshold;
}

// How much the scroller is zoomed out, by CSS zoom or by a browser zoom below 100%.
function getZoomOutScale(root: HTMLElement) {
  const view = root.ownerDocument.defaultView;
  let cssZoom = root.currentCSSZoom;
  if (!cssZoom) {
    // Before Chrome 128: the computed zoom does not include the ancestors'.
    cssZoom = 1;
    for (let element: Element | null = root; element; element = element.parentElement) {
      cssZoom *= Number(view?.getComputedStyle(element).zoom) || 1;
    }
  }
  return Math.min(1, cssZoom * Math.min(1, view?.devicePixelRatio || 1));
}

export function useMessageListBehavior(parameters: {
  itemIds: string[];
  /**
   * The estimated height of a row in pixels, used until the row is measured.
   */
  estimatedItemSize: number;
  onReachTop?: () => void;
  onReachBottom?: () => void;
  messages: ChatMessage[];
  hasMoreHistory: boolean;
  loadMoreHistory(): Promise<void>;
  autoScrollEnabled: boolean;
  autoScrollBuffer: number;
  isStreaming: boolean;
}) {
  const {
    itemIds,
    estimatedItemSize,
    onReachTop,
    onReachBottom,
    messages,
    hasMoreHistory,
    loadMoreHistory,
    autoScrollEnabled,
    autoScrollBuffer,
    isStreaming,
  } = parameters;
  const rootRef = React.useRef<HTMLDivElement | null>(null);
  const rowElementsRef = React.useRef(new Map<string, HTMLDivElement | null>());
  const previousItemIdsRef = React.useRef<string[]>(itemIds);
  const itemIdsRef = React.useRef(itemIds);
  itemIdsRef.current = itemIds;
  const anchorRef = React.useRef<ScrollAnchor | null>(null);
  const topReachedRef = React.useRef(false);
  const topLoadInFlightRef = React.useRef(false);
  const resizeFrameRef = React.useRef(0);
  // Last visible scroller height, kept across observer re-subscriptions (e.g. while hidden).
  const viewportHeightRef = React.useRef<number | null>(null);
  // Offset the hook last set or saw in a scroll event; a different live offset is a pending reader scroll.
  const lastScrollTopRef = React.useRef(0);
  const isMountedRef = React.useRef(true);
  const hasMountedRef = React.useRef(false);
  // Offset of a scroll the hook made itself (mount, resize re-pin); its scroll event must not load history.
  const programmaticScrollTopRef = React.useRef<number | null>(null);
  // Offset of the resize re-pin (or of its clamp), until the reader scrolls.
  const repinnedScrollTopRef = React.useRef<number | null>(null);
  const isStreamingRef = React.useRef(isStreaming);
  isStreamingRef.current = isStreaming;
  const wasStreamingRef = React.useRef(isStreaming);
  const lastScrollHeightRef = React.useRef(0);
  const [isAtBottom, setIsAtBottom] = React.useState(true);
  const [unseenMessageCount, setUnseenMessageCount] = React.useState(0);
  const isAtBottomRef = React.useRef(true);
  const unseenMessageCountRef = React.useRef(0);
  const setRootElement = React.useCallback((node: HTMLDivElement | null) => {
    rootRef.current = node;
  }, []);
  const messageById = React.useMemo(() => {
    const nextMap = new Map<string, ChatMessage>();

    messages.forEach((message) => {
      nextMap.set(message.id, message);
    });

    return nextMap;
  }, [messages]);

  // Latest-ref so `updateIsAtBottom` (which sits in many dependency arrays)
  // stays stable across inline-callback renders.
  const onReachBottomRef = React.useRef(onReachBottom);
  onReachBottomRef.current = onReachBottom;

  const updateIsAtBottom = React.useCallback(
    (options?: { silent?: boolean }) => {
      const nextIsAtBottom = isScrollableToBottom(rootRef.current, autoScrollBuffer);
      lastScrollHeightRef.current = rootRef.current?.scrollHeight ?? 0;
      const previousIsAtBottom = isAtBottomRef.current;

      isAtBottomRef.current = nextIsAtBottom;
      setIsAtBottom((previous) => (previous === nextIsAtBottom ? previous : nextIsAtBottom));

      // `onReachBottom` fires only on a `false → true` transition (strict
      // "reach" semantics): once per entry into the bottom zone, never while
      // pinned (streaming growth and appends-while-pinned are `true → true`).
      // The `silent` mode re-seeds the latch without firing — used for
      // item-set replacement (conversation switch) so switch-induced layout
      // can never fire the callback.
      if (!options?.silent && !previousIsAtBottom && nextIsAtBottom) {
        onReachBottomRef.current?.();
      }

      return nextIsAtBottom;
    },
    [autoScrollBuffer],
  );

  const updateUnseenMessageCount = React.useCallback((nextCount: number) => {
    unseenMessageCountRef.current = nextCount;
    setUnseenMessageCount((previous) => (previous === nextCount ? previous : nextCount));
  }, []);

  const captureAnchor = React.useCallback((ids: string[]): ScrollAnchor | null => {
    const root = rootRef.current;

    if (!root) {
      return null;
    }

    const containerRect = root.getBoundingClientRect();

    for (const id of ids) {
      const element = rowElementsRef.current.get(id);

      if (!element) {
        continue;
      }

      const rect = element.getBoundingClientRect();

      if (rect.bottom <= containerRect.top || rect.top >= containerRect.bottom) {
        continue;
      }

      return {
        id,
        offsetFromBottom: containerRect.bottom - rect.bottom,
      };
    }

    return null;
  }, []);

  const restoreAnchor = React.useCallback((anchor: ScrollAnchor | null) => {
    const root = rootRef.current;

    if (!root || !anchor) {
      return false;
    }

    const element = rowElementsRef.current.get(anchor.id);

    if (!element) {
      return false;
    }

    const containerBottom = root.getBoundingClientRect().bottom;
    const nextOffsetFromBottom = containerBottom - element.getBoundingClientRect().bottom;

    root.scrollTop += anchor.offsetFromBottom - nextOffsetFromBottom;
    lastScrollTopRef.current = root.scrollTop;

    return true;
  }, []);

  const scrollToBottom = React.useCallback(
    (options?: { behavior?: ScrollBehavior }) => {
      const root = rootRef.current;

      if (!root) {
        return;
      }

      if (typeof root.scrollTo === 'function') {
        root.scrollTo({
          top: root.scrollHeight,
          behavior: options?.behavior ?? 'auto',
        });
      } else {
        root.scrollTop = root.scrollHeight;
      }
      lastScrollTopRef.current = root.scrollTop;
      updateIsAtBottom();
      updateUnseenMessageCount(0);
      anchorRef.current = captureAnchor(itemIdsRef.current);
    },
    [captureAnchor, updateIsAtBottom, updateUnseenMessageCount],
  );

  const registerRowElement = React.useCallback((id: string, element: HTMLDivElement | null) => {
    if (element == null) {
      rowElementsRef.current.delete(id);
      return;
    }

    rowElementsRef.current.set(id, element);
  }, []);

  const scheduleResizeRestore = React.useCallback(() => {
    if (typeof requestAnimationFrame !== 'function') {
      // SSR / non-browser environments don't have rAF — bail rather than throw.
      return;
    }
    cancelAnimationFrame(resizeFrameRef.current);
    resizeFrameRef.current = requestAnimationFrame(() => {
      // Guard against the frame firing after unmount: once the cleanup runs
      // we shouldn't touch DOM refs or call state setters (#10).
      if (!isMountedRef.current) {
        return;
      }
      if (isAtBottomRef.current && autoScrollEnabled && isStreamingRef.current) {
        // Follow streaming content: the row grew (new tokens), scroll to stay at bottom.
        // Only auto-scroll during streaming so that user-initiated resizes (e.g.
        // expanding/collapsing tool or reasoning sections) do not cause unwanted scrolling.
        // scrollToBottom() already calls updateIsAtBottom() and captureAnchor() internally.
        scrollToBottom();
      } else {
        if (!isAtBottomRef.current) {
          restoreAnchor(anchorRef.current);
        }
        updateIsAtBottom();
        anchorRef.current = captureAnchor(itemIdsRef.current);
      }
    });
  }, [autoScrollEnabled, captureAnchor, restoreAnchor, scrollToBottom, updateIsAtBottom]);

  const maybeLoadMoreHistory = React.useCallback(async () => {
    const root = rootRef.current;

    if (!root || !hasMoreHistory || topLoadInFlightRef.current) {
      return;
    }

    if (root.scrollTop > estimatedItemSize) {
      topReachedRef.current = false;
      return;
    }

    if (topReachedRef.current) {
      return;
    }

    topReachedRef.current = true;
    topLoadInFlightRef.current = true;
    onReachTop?.();

    try {
      await loadMoreHistory();
    } finally {
      topLoadInFlightRef.current = false;
    }
  }, [estimatedItemSize, hasMoreHistory, loadMoreHistory, onReachTop]);

  const handleScroll = React.useCallback(() => {
    const root = rootRef.current;

    if (!root) {
      return;
    }
    // The browser clamping our resize re-pin (viewport grew back, content shrank) is not the reader's scroll.
    const repinnedScrollTop = repinnedScrollTopRef.current;
    const maxScrollTop = root.scrollHeight - root.clientHeight;
    const isRepinClamp =
      repinnedScrollTop != null &&
      lastScrollTopRef.current === repinnedScrollTop &&
      // Not above the re-pin (WebKit can report an unchanged offset), and still at the bottom.
      root.scrollTop <= repinnedScrollTop &&
      // `scrollHeight` and `clientHeight` are rounded to CSS pixels, which are coarser when zoomed out.
      maxScrollTop - root.scrollTop < 1 + 1 / getZoomOutScale(root);
    lastScrollTopRef.current = root.scrollTop;

    anchorRef.current = captureAnchor(itemIdsRef.current);
    const nextIsAtBottom = updateIsAtBottom();

    if (nextIsAtBottom) {
      updateUnseenMessageCount(0);
    }

    // Only the event still at the programmatic scroll's offset is skipped; a coalesced user scroll elsewhere loads.
    const isProgrammaticScrollEvent =
      isRepinClamp || root.scrollTop === programmaticScrollTopRef.current;
    programmaticScrollTopRef.current = null;
    if (isRepinClamp) {
      repinnedScrollTopRef.current = root.scrollTop;
    } else if (!isProgrammaticScrollEvent) {
      repinnedScrollTopRef.current = null;
    }

    if (root.scrollTop > estimatedItemSize) {
      topReachedRef.current = false;
      return;
    }

    if (!isProgrammaticScrollEvent) {
      void maybeLoadMoreHistory();
    }
  }, [
    captureAnchor,
    estimatedItemSize,
    maybeLoadMoreHistory,
    updateIsAtBottom,
    updateUnseenMessageCount,
  ]);

  const pinToBottom = React.useCallback(() => {
    const scrollTopBefore = rootRef.current?.scrollTop ?? 0;
    scrollToBottom({ behavior: 'instant' });
    // The scroll event this emits must not load history; none is emitted if the list did not move.
    const scrollTop = rootRef.current?.scrollTop ?? 0;
    programmaticScrollTopRef.current = scrollTop === scrollTopBefore ? null : scrollTop;
  }, [scrollToBottom]);

  React.useLayoutEffect(() => {
    // Mount only. Runs before the first `updateIsAtBottom()` so the latch stays true and
    // `onReachBottom` doesn't fire; `instant` overrides CSS smooth scrolling so the scroll is synchronous.
    if (hasMountedRef.current) {
      return;
    }
    hasMountedRef.current = true;
    if (autoScrollEnabled && itemIdsRef.current.length > 0) {
      pinToBottom();
    }
  }, [autoScrollEnabled, pinToBottom]);

  React.useLayoutEffect(() => {
    updateIsAtBottom();
    anchorRef.current = captureAnchor(itemIdsRef.current);
  }, [captureAnchor, updateIsAtBottom]);

  React.useLayoutEffect(() => {
    const root = rootRef.current;
    const previousItemIds = previousItemIdsRef.current;
    const changeKind = classifyItemChange(previousItemIds, itemIds);
    // The commit that ends a stream can also carry its last chunk.
    const wasStreaming = wasStreamingRef.current;
    wasStreamingRef.current = isStreaming;
    const previousScrollHeight = lastScrollHeightRef.current;

    if (changeKind === 'prepend' || changeKind === 'other') {
      restoreAnchor(anchorRef.current);
    } else if (changeKind === 'append') {
      const appendedIds = itemIds.slice(previousItemIds.length);
      const lastAppendedMessage = appendedIds.length
        ? messageById.get(appendedIds[appendedIds.length - 1])
        : null;

      if ((autoScrollEnabled && isAtBottomRef.current) || lastAppendedMessage?.role === 'user') {
        scrollToBottom();
      } else if (appendedIds.length > 0) {
        updateUnseenMessageCount(unseenMessageCountRef.current + appendedIds.length);
      }
    } else if (
      root &&
      autoScrollEnabled &&
      (isStreaming || wasStreaming) &&
      root.scrollHeight > previousScrollHeight &&
      previousScrollHeight - root.clientHeight - root.scrollTop <= autoScrollBuffer
    ) {
      // Follow streamed content before measuring, or a chunk taller than the buffer reads as scrolled away.
      scrollToBottom({ behavior: 'instant' });
    }

    const nextIsAtBottom = updateIsAtBottom({ silent: changeKind === 'other' });

    if (nextIsAtBottom) {
      updateUnseenMessageCount(0);
    }

    anchorRef.current = captureAnchor(itemIds);
    topReachedRef.current = false;
    previousItemIdsRef.current = itemIds;
  }, [
    autoScrollBuffer,
    autoScrollEnabled,
    captureAnchor,
    isStreaming,
    itemIds,
    messageById,
    restoreAnchor,
    scrollToBottom,
    updateIsAtBottom,
    updateUnseenMessageCount,
  ]);

  React.useEffect(() => {
    const root = rootRef.current;

    if (!root || typeof globalThis.ResizeObserver === 'undefined') {
      return undefined;
    }

    // A viewport that shrinks (typing indicator, composer, window) fires no scroll event.
    if (root.clientHeight > 0) {
      viewportHeightRef.current = root.clientHeight;
    }
    const observer = new globalThis.ResizeObserver(() => {
      const height = root.clientHeight;
      const previousHeight = viewportHeightRef.current;
      // Unchanged, or hidden by a `display: none` ancestor (compare against the last visible height).
      if (height === previousHeight || height === 0) {
        return;
      }
      viewportHeightRef.current = height;
      if (previousHeight == null || !autoScrollEnabled || !isAtBottomRef.current) {
        return;
      }
      // A scroll whose event is pending (the reader's, or a browser clamp) is left to the scroll handler.
      if (root.scrollTop !== lastScrollTopRef.current) {
        return;
      }
      // Exactly at the old bottom (1px for fractional offsets): content that grew in the same
      // frame, or a reader elsewhere in the buffer zone, is not moved.
      if (isScrollableToBottom(root, 1, previousHeight)) {
        pinToBottom();
        repinnedScrollTopRef.current = root.scrollTop;
      }
    });
    observer.observe(root);

    return () => observer.disconnect();
  }, [autoScrollEnabled, pinToBottom]);

  React.useEffect(() => {
    // Restore on (re)mount so the resize-driven auto-scroll keeps working after
    // a StrictMode mount → cleanup → mount cycle, which would otherwise leave
    // `isMountedRef.current` stuck at `false` from the dev-only first cleanup.
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(resizeFrameRef.current);
      }
    };
  }, []);

  const contextValue = React.useMemo(
    () => ({
      isAtBottom,
      unseenMessageCount,
      scrollToBottom,
    }),
    [isAtBottom, scrollToBottom, unseenMessageCount],
  );

  return {
    contextValue,
    handleScroll,
    ownerState: {
      messageCount: itemIds.length,
      isAtBottom,
    } satisfies MessageListRootOwnerState,
    registerRowElement,
    scheduleResizeRestore,
    scrollToBottom,
    setRootElement,
  };
}
