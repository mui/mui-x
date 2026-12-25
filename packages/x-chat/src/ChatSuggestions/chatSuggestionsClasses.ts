import generateUtilityClass from '@mui/utils/generateUtilityClass';
import generateUtilityClasses from '@mui/utils/generateUtilityClasses';
import { createUseUtilityClasses } from '../internals/createUseUtilityClasses';

export interface ChatSuggestionsClasses {
  /** Styles applied to the root element. */
  root: string;
  /** Styles applied to each suggestion item. */
  item: string;
}

export type ChatSuggestionsClassKey = keyof ChatSuggestionsClasses;

export function getChatSuggestionsUtilityClass(slot: string): string {
  return generateUtilityClass('MuiChatSuggestions', slot);
}

export const chatSuggestionsClasses: ChatSuggestionsClasses = generateUtilityClasses(
  'MuiChatSuggestions',
  ['root', 'item'],
);

export const useChatSuggestionsUtilityClasses =
  /* #__PURE__ */ createUseUtilityClasses(chatSuggestionsClasses);
