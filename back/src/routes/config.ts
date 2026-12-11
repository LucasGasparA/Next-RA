import express from 'express';

export function configRouter(): express.Router {
  const r = express.Router();
  r.get('/api/config', (_req, res) => {
    res.json({ raExtensionId: process.env.RA_EXTENSION_ID || null });
  });
  return r;
}
