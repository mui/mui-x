'use client';
import * as React from 'react';
import { useGridSelector } from '@mui/x-data-grid-pro';
import { useGridPrivateApiContext } from '../hooks/utils/useGridPrivateApiContext';
import { useGridRootProps } from '../hooks/utils/useGridRootProps';
import { gridConditionalFormattingSelector } from '../hooks/features/conditionalFormatting/gridConditionalFormattingSelectors';
import { getConditionalFormattingCss } from '../hooks/features/conditionalFormatting/gridConditionalFormattingUtils';

/**
 * The styles of the conditional formatting rules, kept out of the root styles
 * so a change of the rules only replaces them.
 */
export function GridConditionalFormattingStyles() {
  const apiRef = useGridPrivateApiContext();
  const rootProps = useGridRootProps();
  const model = useGridSelector(apiRef, gridConditionalFormattingSelector);
  const css = React.useMemo(
    () => getConditionalFormattingCss(model, apiRef.current.instanceId.id),
    [apiRef, model],
  );
  if (css === '') {
    return null;
  }
  // As a child, React 18 escapes the `>` of the selectors on the server.
  // eslint-disable-next-line react/no-danger
  return <style nonce={rootProps.nonce} dangerouslySetInnerHTML={{ __html: css }} />;
}
