import generateUtilityClass from '@mui/utils/generateUtilityClass';
import generateUtilityClasses from '@mui/utils/generateUtilityClasses';
import { createUseUtilityClasses } from '../internals/createUseUtilityClasses';

export interface ChatMessageSourceClasses {
  /** Styles applied to the root element. */
  root: string;
  /** Styles applied to the index badge element. */
  index: string;
  /** Styles applied to the link element. */
  link: string;
}

export type ChatMessageSourceClassKey = keyof ChatMessageSourceClasses;

export function getChatMessageSourceUtilityClass(slot: string): string {
  return generateUtilityClass('MuiChatMessageSource', slot);
}

export const chatMessageSourceClasses: ChatMessageSourceClasses = generateUtilityClasses(
  'MuiChatMessageSource',
  ['root', 'index', 'link'],
);

export const useChatMessageSourceUtilityClasses =
  /* #__PURE__ */ createUseUtilityClasses(chatMessageSourceClasses);
