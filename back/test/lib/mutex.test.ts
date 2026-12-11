import { describe, expect, it } from 'vitest';
import { Mutex } from '../../src/lib/mutex.js';

describe('Mutex', () => {
  it('serializes and survives a rejected task', async () => {
    const m = new Mutex();
    const order: string[] = [];
    const a = m.run(async () => {
      await new Promise((r) => setTimeout(r, 20));
      order.push('a');
      throw new Error('boom');
    });
    const b = m.run(async () => {
      order.push('b');
      return 1;
    });
    await expect(a).rejects.toThrow('boom');
    expect(await b).toBe(1);
    expect(order).toEqual(['a', 'b']);
  });
});
