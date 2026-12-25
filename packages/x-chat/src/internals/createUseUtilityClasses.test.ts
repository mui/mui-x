import { describe, expect, it } from 'vitest';
import { createUseUtilityClasses } from './createUseUtilityClasses';
import { chatBoxClasses, useChatBoxUtilityClasses } from '../ChatBox/chatBoxClasses';
import {
  chatMessageClasses,
  useChatMessageUtilityClasses,
} from '../ChatMessage/chatMessageClasses';

describe('createUseUtilityClasses', () => {
  it('returns the generated base classes when no overrides are provided', () => {
    expect(useChatBoxUtilityClasses(undefined)).toEqual(chatBoxClasses);
    expect(useChatMessageUtilityClasses(undefined)).toEqual(chatMessageClasses);
  });

  it('appends custom class overrides per slot', () => {
    expect(useChatBoxUtilityClasses({ root: 'custom-root', layout: 'custom-layout' })).toEqual({
      root: `${chatBoxClasses.root} custom-root`,
      layout: `${chatBoxClasses.layout} custom-layout`,
      conversationsPane: chatBoxClasses.conversationsPane,
      threadPane: chatBoxClasses.threadPane,
    });
  });

  it('ignores empty or undefined override values', () => {
    const useClasses = createUseUtilityClasses({ root: 'MuiTest-root', item: 'MuiTest-item' });
    expect(useClasses({ root: '', item: undefined })).toEqual({
      root: 'MuiTest-root',
      item: 'MuiTest-item',
    });
  });

  it('preserves global state classes like Mui-error', () => {
    const resolved = useChatMessageUtilityClasses({ error: 'my-error' });
    expect(resolved.error).toBe(`${chatMessageClasses.error} my-error`);
  });
});
