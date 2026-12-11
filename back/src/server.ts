import path from 'node:path';
import express from 'express';
import { createApp } from './app.js';
import { env } from './env.js';
import { frontDist } from './paths.js';
import { ensureSeed } from './repos/seed.js';

await ensureSeed();
const app = createApp();

if (env.NODE_ENV === 'production') {
  const dist = frontDist;
  app.use(express.static(dist));
  // SPA fallback for anything that isn't an API or auth route.
  app.get(/^\/(?!api(?:\/|$)|auth(?:\/|$)).*/, (_req, res) => {
    res.sendFile(path.join(dist, 'index.html'));
  });
}

const port = env.PORT ?? 8080;
app.listen(port, () => {
  console.log(`Next RA listening on :${port}`);
});
