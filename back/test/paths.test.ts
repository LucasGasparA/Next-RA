import { describe, expect, it } from 'vitest';
import path from 'node:path';
import { existsSync } from 'node:fs';
import { frontDist } from '../src/paths.js';

describe('frontDist', () => {
  it('points at <repo>/front/dist regardless of cwd', () => {
    const repo = path.resolve(import.meta.dirname, '../..');
    expect(frontDist).toBe(path.join(repo, 'front', 'dist'));
    expect(existsSync(path.join(repo, 'front', 'package.json'))).toBe(true);
  });
});
