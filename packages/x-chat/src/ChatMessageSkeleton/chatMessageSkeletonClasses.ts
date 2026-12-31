import generateUtilityClass from '@mui/utils/generateUtilityClass';
import generateUtilityClasses from '@mui/utils/generateUtilityClasses';
import { createUseUtilityClasses } from '../internals/createUseUtilityClasses';

export interface ChatMessageSkeletonClasses {
  /** Styles applied to the root element. */
  root: string;
  /** Styles applied to each shimmer line element. */
  line: string;
}

export type ChatMessageSkeletonClassKey = keyof ChatMessageSkeletonClasses;

export function getChatMessageSkeletonUtilityClass(slot: string): string {
  return generateUtilityClass('MuiChatMessageSkeleton', slot);
}

export const chatMessageSkeletonClasses: ChatMessageSkeletonClasses = generateUtilityClasses(
  'MuiChatMessageSkeleton',
  ['root', 'line'],
);

export const useChatMessageSkeletonUtilityClasses = /* #__PURE__ */ createUseUtilityClasses(
  chatMessageSkeletonClasses,
);
