import generateUtilityClass from '@mui/utils/generateUtilityClass';
import generateUtilityClasses from '@mui/utils/generateUtilityClasses';
import { createUseUtilityClasses } from '../internals/createUseUtilityClasses';

export interface ChatUnreadMarkerClasses {
  /** Styles applied to the root element. */
  root: string;
  /** Styles applied to the label element. */
  label: string;
}

export type ChatUnreadMarkerClassKey = keyof ChatUnreadMarkerClasses;

export function getChatUnreadMarkerUtilityClass(slot: string): string {
  return generateUtilityClass('MuiChatUnreadMarker', slot);
}

export const chatUnreadMarkerClasses: ChatUnreadMarkerClasses = generateUtilityClasses(
  'MuiChatUnreadMarker',
  ['root', 'label'],
);

export const useChatUnreadMarkerUtilityClasses =
  /* #__PURE__ */ createUseUtilityClasses(chatUnreadMarkerClasses);
