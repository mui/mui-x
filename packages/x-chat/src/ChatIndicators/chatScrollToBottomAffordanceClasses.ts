import generateUtilityClass from '@mui/utils/generateUtilityClass';
import generateUtilityClasses from '@mui/utils/generateUtilityClasses';
import { createUseUtilityClasses } from '../internals/createUseUtilityClasses';

export interface ChatScrollToBottomAffordanceClasses {
  /** Styles applied to the root element. */
  root: string;
}

export type ChatScrollToBottomAffordanceClassKey = keyof ChatScrollToBottomAffordanceClasses;

export function getChatScrollToBottomAffordanceUtilityClass(slot: string): string {
  return generateUtilityClass('MuiChatScrollToBottomAffordance', slot);
}

export const chatScrollToBottomAffordanceClasses: ChatScrollToBottomAffordanceClasses =
  generateUtilityClasses('MuiChatScrollToBottomAffordance', ['root']);

export const useChatScrollToBottomAffordanceUtilityClasses =
  /* #__PURE__ */ createUseUtilityClasses(chatScrollToBottomAffordanceClasses);
