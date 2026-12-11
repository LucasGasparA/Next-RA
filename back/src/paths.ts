import path from 'node:path';

// Valid from both back/src/*.ts and back/dist/*.js (two levels below the repo root).
export const frontDist = path.resolve(import.meta.dirname, '../../front/dist');
