import generateUtilityClass from '@mui/utils/generateUtilityClass';
import generateUtilityClasses from '@mui/utils/generateUtilityClasses';
import { createUseUtilityClasses } from '../internals/createUseUtilityClasses';

export interface ChatMessageSourcesClasses {
  /** Styles applied to the root element. */
  root: string;
  /** Styles applied to the label element. */
  label: string;
  /** Styles applied to the list element. */
  list: string;
}

export type ChatMessageSourcesClassKey = keyof ChatMessageSourcesClasses;

export function getChatMessageSourcesUtilityClass(slot: string): string {
  return generateUtilityClass('MuiChatMessageSources', slot);
}

export const chatMessageSourcesClasses: ChatMessageSourcesClasses = generateUtilityClasses(
  'MuiChatMessageSources',
  ['root', 'label', 'list'],
);

export const useChatMessageSourcesUtilityClasses =
  /* #__PURE__ */ createUseUtilityClasses(chatMessageSourcesClasses);
