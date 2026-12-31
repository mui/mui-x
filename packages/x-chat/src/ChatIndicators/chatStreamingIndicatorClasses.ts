import generateUtilityClass from '@mui/utils/generateUtilityClass';
import generateUtilityClasses from '@mui/utils/generateUtilityClasses';
import { createUseUtilityClasses } from '../internals/createUseUtilityClasses';

export interface ChatStreamingIndicatorClasses {
  /** Styles applied to the root element (the dots). */
  root: string;
  /** Styles applied to the waiting-phase assistant row wrapper. */
  row: string;
  /** Styles applied to the waiting-phase typing bubble. */
  bubble: string;
}

export type ChatStreamingIndicatorClassKey = keyof ChatStreamingIndicatorClasses;

export function getChatStreamingIndicatorUtilityClass(slot: string): string {
  return generateUtilityClass('MuiChatStreamingIndicator', slot);
}

export const chatStreamingIndicatorClasses: ChatStreamingIndicatorClasses = generateUtilityClasses(
  'MuiChatStreamingIndicator',
  ['root', 'row', 'bubble'],
);

export const useChatStreamingIndicatorUtilityClasses = /* #__PURE__ */ createUseUtilityClasses(
  chatStreamingIndicatorClasses,
);
