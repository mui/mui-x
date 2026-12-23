import { describe, expect, it } from 'vitest';
import { waitFor } from './wait-for';

describe('waitFor', () => {
  it('resolves with the value when the promise settles in time', async () => {
    expect(await waitFor(Promise.resolve('ok'), 1000)).toBe('ok');
  });

  it('resolves to undefined when the promise is too slow', async () => {
    expect(await waitFor(new Promise(() => {}), 0)).toBeUndefined();
  });

  it('rejects with the promise error', async () => {
    await expect(waitFor(Promise.reject(new Error('boom')), 1000)).rejects.toThrow('boom');
  });

  it('rejects with the abort reason when the signal fires', async () => {
    const controller = new AbortController();
    const wait = waitFor(new Promise(() => {}), 1000, controller.signal);
    controller.abort(new Error('cancelled'));

    await expect(wait).rejects.toThrow('cancelled');
  });

  it('rejects right away when the signal is already aborted', async () => {
    const controller = new AbortController();
    controller.abort(new Error('cancelled'));

    await expect(waitFor(Promise.resolve('ok'), 1000, controller.signal)).rejects.toThrow(
      'cancelled',
    );
  });
});
