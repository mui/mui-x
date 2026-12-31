import generateUtilityClass from '@mui/utils/generateUtilityClass';
import generateUtilityClasses from '@mui/utils/generateUtilityClasses';
import { createUseUtilityClasses } from '../internals/createUseUtilityClasses';

export interface ChatMessageListClasses {
  /** Styles applied to the message list root element. */
  root: string;
  /** Styles applied to the message list scroller element. */
  scroller: string;
  /** Styles applied to the message list content element. */
  content: string;
}

export type ChatMessageListClassKey = keyof ChatMessageListClasses;

export function getChatMessageListUtilityClass(slot: string): string {
  return generateUtilityClass('MuiChatMessageList', slot);
}

export const chatMessageListClasses: ChatMessageListClasses = generateUtilityClasses(
  'MuiChatMessageList',
  ['root', 'scroller', 'content'],
);

export const useChatMessageListUtilityClasses =
  /* #__PURE__ */ createUseUtilityClasses(chatMessageListClasses);
