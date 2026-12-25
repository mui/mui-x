import generateUtilityClass from '@mui/utils/generateUtilityClass';
import generateUtilityClasses from '@mui/utils/generateUtilityClasses';
import { createUseUtilityClasses } from '../internals/createUseUtilityClasses';

export interface ChatTypingIndicatorClasses {
  /** Styles applied to the root element. */
  root: string;
}

export type ChatTypingIndicatorClassKey = keyof ChatTypingIndicatorClasses;

export function getChatTypingIndicatorUtilityClass(slot: string): string {
  return generateUtilityClass('MuiChatTypingIndicator', slot);
}

export const chatTypingIndicatorClasses: ChatTypingIndicatorClasses = generateUtilityClasses(
  'MuiChatTypingIndicator',
  ['root'],
);

export const useChatTypingIndicatorUtilityClasses = /* #__PURE__ */ createUseUtilityClasses(
  chatTypingIndicatorClasses,
);
