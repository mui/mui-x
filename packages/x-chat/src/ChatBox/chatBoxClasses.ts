import generateUtilityClass from '@mui/utils/generateUtilityClass';
import generateUtilityClasses from '@mui/utils/generateUtilityClasses';
import { createUseUtilityClasses } from '../internals/createUseUtilityClasses';

export interface ChatBoxClasses {
  /** Styles applied to the root element. */
  root: string;
  /** Styles applied to the layout element. */
  layout: string;
  /** Styles applied to the conversations pane element. */
  conversationsPane: string;
  /** Styles applied to the thread pane element. */
  threadPane: string;
}

export type ChatBoxClassKey = keyof ChatBoxClasses;

export function getChatBoxUtilityClass(slot: string): string {
  return generateUtilityClass('MuiChatBox', slot);
}

export const chatBoxClasses: ChatBoxClasses = generateUtilityClasses('MuiChatBox', [
  'root',
  'layout',
  'conversationsPane',
  'threadPane',
]);

export const useChatBoxUtilityClasses = /* #__PURE__ */ createUseUtilityClasses(chatBoxClasses);
