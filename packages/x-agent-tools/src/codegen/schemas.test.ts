import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { inputSchema } from './schemas';

const parsePayload = (payload: unknown) =>
  inputSchema.safeParse({ prompt: 'hi', designContext: { type: 'opaque', payload } });

describe('inputSchema', () => {
  it('declares the free-form designContext fields as objects, not a bare `{}`', () => {
    const designContext = z.toJSONSchema(inputSchema, { io: 'input' }).properties!
      .designContext as { oneOf: { properties: Record<string, unknown> }[] };
    const [figma, opaque] = designContext.oneOf;
    const freeForm = { type: 'object', additionalProperties: true };

    expect(figma.properties.variables).toMatchObject(freeForm);
    expect(figma.properties.node).toMatchObject(freeForm);
    expect(opaque.properties.payload).toMatchObject(freeForm);
  });

  it('accepts any object in those fields and keeps its keys', () => {
    const result = parsePayload({ frame: { width: 320 } });

    expect(result.success).toBe(true);
    expect(result.data?.designContext).toEqual({
      type: 'opaque',
      payload: { frame: { width: 320 } },
    });
  });

  it('rejects values that are not objects, matching the advertised schema', () => {
    for (const value of [[1], 'text', 2, true, null]) {
      expect(parsePayload(value).success).toBe(false);
    }
  });
});
