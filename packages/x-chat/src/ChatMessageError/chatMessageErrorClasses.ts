import generateUtilityClass from '@mui/utils/generateUtilityClass';
import generateUtilityClasses from '@mui/utils/generateUtilityClasses';
import { createUseUtilityClasses } from '../internals/createUseUtilityClasses';

export interface ChatMessageErrorClasses {
  /** Styles applied to the root element. */
  root: string;
  /** Styles applied to the message text element. */
  message: string;
  /** Styles applied to the retry button. */
  retryButton: string;
}

export type ChatMessageErrorClassKey = keyof ChatMessageErrorClasses;

export function getChatMessageErrorUtilityClass(slot: string): string {
  return generateUtilityClass('MuiChatMessageError', slot);
}

export const chatMessageErrorClasses: ChatMessageErrorClasses = generateUtilityClasses(
  'MuiChatMessageError',
  ['root', 'message', 'retryButton'],
);

export const useChatMessageErrorUtilityClasses =
  /* #__PURE__ */ createUseUtilityClasses(chatMessageErrorClasses);
