import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { buildDashboardData } from '../domain/metrics.js';
import { mergeComplaints, rawComplaintId } from '../domain/merge.js';
import type { DashboardData, RawComplaint } from '../domain/types.js';
import { dbMutex } from '../lib/mutex.js';
import { fetchAllComplaints, RaError, refreshAccessToken } from '../ra/client.js';
import { decryptToken, encryptToken } from '../ra/tokenCrypto.js';
import { loadDb, saveRefresh } from '../repos/complaints.js';
import { deleteSetting, getSetting, setSetting } from '../repos/settings.js';
import { appendSnapshot } from '../repos/snapshots.js';

const TOKEN_KEY = 'refresh_token_enc';
// Valid from both back/src/services and back/dist/services.
const SAMPLE_FILE = path.resolve(import.meta.dirname, '../../fixtures/sample_response.json');

const isDemo = (): boolean => process.env.RADAR_DEMO === '1';

async function fetchNow(): Promise<{ items: RawComplaint[]; complete: boolean }> {
  if (isDemo()) {
    const payload = JSON.parse(await readFile(SAMPLE_FILE, 'utf8')) as { data: RawComplaint[] };
    return { items: payload.data, complete: true };
  }
  const enc = await getSetting(TOKEN_KEY);
  if (!enc) throw new RaError('Nenhum refresh_token configurado. Conecte ao Reclame Aqui.');
  const refreshToken = decryptToken(enc);
  const tokens = await refreshAccessToken(refreshToken);
  if (tokens.refreshToken !== refreshToken) await setSetting(TOKEN_KEY, encryptToken(tokens.refreshToken));
  return fetchAllComplaints(tokens.accessToken);
}

export async function runRefreshCycle(now: Date): Promise<DashboardData> {
  const { items, complete } = await fetchNow(); // slow HTTP stays outside the mutex
  const fetchedIds = new Set(items.map(rawComplaintId).filter((id): id is string => id !== null));
  // Under dbMutex (the edit routes take it too): re-read the current DB, merge the API-owned
  // fields from the fetch over it, write. saveRefresh never writes user-owned fields or lists
  // either, so an edit can't be undone even by a writer that bypasses the lock.
  const data = await dbMutex.run(async () => {
    const before = await loadDb();
    await saveRefresh(before, mergeComplaints(before, items, complete, now), fetchedIds);
    return buildDashboardData(await loadDb(), now); // fresh state, edits included
  });
  await appendSnapshot(data.ar, now);
  return data;
}

/** Saves the token and runs the first cycle. Returns the error message on failure (and drops the bad token), else null. */
export async function applyNewToken(token: string, now: Date): Promise<string | null> {
  if (!token && !isDemo()) return 'Cole o refresh_token antes de continuar.';
  if (!isDemo()) await setSetting(TOKEN_KEY, encryptToken(token));
  try {
    await runRefreshCycle(now);
    return null;
  } catch (err) {
    if (!(err instanceof RaError)) throw err;
    if (!isDemo()) await deleteSetting(TOKEN_KEY);
    return err.message;
  }
}
