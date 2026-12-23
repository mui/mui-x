'use client';
import * as React from 'react';
import useSlotProps from '@mui/utils/useSlotProps';
import useForkRef from '@mui/utils/useForkRef';
import type { SlotComponentProps } from '@mui/utils/types';
import type { ChatPartRenderer, ChatPartRendererProps } from '../../renderers/chatPartRenderer';
import type { ChatReasoningMessagePart } from '../../types/chat-message-parts';
import type { ChatRole } from '../../types/chat-entities';
import { useChatLocaleText } from '../../chat/internals/ChatLocaleContext';
import { useMessageContentTabIndex } from '../../message-list/internals/MessageRovingContext';
import { useDisclosure } from './useDisclosure';

export interface ReasoningPartOwnerState {
  messageId: string;
  role: ChatRole;
  streaming: boolean;
}

/**
 * Default expanded state of a reasoning block: a static `boolean`, or a resolver
 * returning `true`/`false` to control the block or `undefined` to keep the built-in
 * default (open while streaming, collapsed once done).
 */
export type ChatReasoningExpand =
  boolean | ((ownerState: ReasoningPartOwnerState) => boolean | undefined);

export interface ReasoningPartSlots {
  root: React.ElementType;
  summary: React.ElementType;
  content: React.ElementType;
}

export interface ReasoningPartSlotProps {
  root?: SlotComponentProps<'details', {}, ReasoningPartOwnerState>;
  summary?: SlotComponentProps<'summary', {}, ReasoningPartOwnerState>;
  content?: SlotComponentProps<'div', {}, ReasoningPartOwnerState>;
}

export interface ReasoningPartProps extends ChatPartRendererProps<ChatReasoningMessagePart> {
  className?: string;
  slots?: Partial<ReasoningPartSlots>;
  slotProps?: ReasoningPartSlotProps;
  /**
   * Default expanded state of the reasoning block. A static `boolean`, or a resolver
   * `(ownerState) => boolean | undefined`. The resolved value is applied whenever it
   * changes (for example when streaming ends); a manual toggle is respected until then.
   * Returning `undefined` keeps the built-in default: open while streaming, collapsed once done.
   * @example
   * defaultExpanded={false} // stay collapsed, even while streaming
   */
  defaultExpanded?: ChatReasoningExpand;
}

export type ReasoningPartExternalProps = Omit<
  ReasoningPartProps,
  'index' | 'message' | 'onToolCall' | 'part'
>;

type ReasoningPartComponent = ((
  props: ReasoningPartProps & React.RefAttributes<HTMLDetailsElement>,
) => React.JSX.Element) & { propTypes?: any };

export const ReasoningPart = React.forwardRef(function ReasoningPart(
  props: ReasoningPartProps,
  ref: React.Ref<HTMLDetailsElement>,
) {
  const {
    className,
    defaultExpanded,
    index,
    message,
    onToolCall,
    part,
    slots,
    slotProps,
    ...other
  } = props;
  void index;
  void onToolCall;
  const localeText = useChatLocaleText();
  const ownerState = React.useMemo<ReasoningPartOwnerState>(
    () => ({
      messageId: message.id,
      role: message.role,
      streaming: part.state === 'streaming',
    }),
    [message.id, message.role, part.state],
  );
  const resolved =
    typeof defaultExpanded === 'function' ? defaultExpanded(ownerState) : defaultExpanded;
  const detailsRef = React.useRef<HTMLDetailsElement>(null);
  const handleRef = useForkRef(ref, detailsRef);
  const [open, setOpen] = useDisclosure(resolved ?? ownerState.streaming, true, detailsRef);
  const Root = slots?.root ?? 'details';
  const Summary = slots?.summary ?? 'summary';
  const Content = slots?.content ?? 'div';
  const rootProps = useSlotProps({
    elementType: Root,
    externalSlotProps: slotProps?.root,
    externalForwardedProps: other,
    ownerState,
    additionalProps: {
      ref: handleRef,
      open,
      className,
    },
  });
  // Inside a roving message list the summary leaves the tab order until the
  // user drills into the message (Enter); it stays mouse-clickable.
  const contentTabIndex = useMessageContentTabIndex();
  const summaryProps = useSlotProps({
    elementType: Summary,
    externalSlotProps: slotProps?.summary,
    ownerState,
    additionalProps: {
      tabIndex: contentTabIndex,
    },
  });
  const contentProps = useSlotProps({
    elementType: Content,
    externalSlotProps: slotProps?.content,
    ownerState,
  });

  // Chained here rather than via `additionalProps`, where a consumer's
  // `slotProps.root.onToggle` would replace it and desync the open state.
  const { onToggle: onToggleProp, open: renderedOpen } =
    rootProps as React.DetailsHTMLAttributes<HTMLDetailsElement>;

  return (
    <Root
      {...rootProps}
      onToggle={(event: React.ToggleEvent<HTMLDetailsElement>) => {
        // Only a user toggle diverges from the rendered value; programmatic ones
        // (e.g. a `slotProps.root.open` override) must not stick after it's removed.
        if (event.currentTarget.open !== renderedOpen) {
          setOpen(event.currentTarget.open);
        }
        onToggleProp?.(event);
      }}
    >
      <Summary {...summaryProps}>
        {ownerState.streaming
          ? localeText.messageReasoningStreamingLabel
          : localeText.messageReasoningLabel}
      </Summary>
      <Content {...contentProps}>{part.text}</Content>
    </Root>
  );
}) as ReasoningPartComponent;

export function createReasoningPartRenderer(
  defaultProps: ReasoningPartExternalProps = {},
): ChatPartRenderer<ChatReasoningMessagePart> {
  return function ReasoningPartRenderer(rendererProps) {
    return <ReasoningPart {...defaultProps} {...rendererProps} />;
  };
}
