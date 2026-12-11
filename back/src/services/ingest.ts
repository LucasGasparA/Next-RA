import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { buildDashboardData } from '../domain/metrics.js';
import { mergeComplaints, rawComplaintId } from '../domain/merge.js';
import type { DashboardData, RawComplaint } from '../domain/types.js';
import { dbMutex } from '../lib/mutex.js';
import { loadDb, saveRefresh } from '../repos/complaints.js';
import { appendSnapshot } from '../repos/snapshots.js';

// Valid from both back/src/services and back/dist/services.
const SAMPLE_FILE = path.resolve(import.meta.dirname, '../../fixtures/sample_response.json');

/** The upload was refused; nothing was written. */
export class IngestRejected extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'IngestRejected';
  }
}

/**
 * The server never calls Reclame Aqui (Cloudflare blocks server-side requests). The
 * complaints arrive from the browser (extension, POST /api/ingest) or, in demo mode,
 * from the sample fixture. Both go through here.
 */
export async function ingestComplaints(items: RawComplaint[], complete: boolean, now: Date): Promise<DashboardData> {
  const fetchedIds = new Set(items.map(rawComplaintId).filter((id): id is string => id !== null));
  // Under dbMutex (the edit routes take it too): re-read the current DB, merge the API-owned
  // fields over it, write. saveRefresh never writes user-owned fields or lists either, so an
  // edit can't be undone even by a writer that bypasses the lock.
  const data = await dbMutex.run(async () => {
    const before = await loadDb();
    // A "complete" empty listing would deactivate everything: almost surely a glitch, refuse it.
    if (complete && fetchedIds.size === 0) {
      const anyActive = Object.values(before.complaints).some((c) => c.source !== 'manual' && !c.deactivated_at);
      if (anyActive) throw new IngestRejected('Nenhuma reclamação recebida; nada foi alterado.');
    }
    await saveRefresh(before, mergeComplaints(before, items, complete, now), fetchedIds);
    return buildDashboardData(await loadDb(), now); // fresh state, edits included
  });
  await appendSnapshot(data.ar, now);
  return data;
}

/** RADAR_DEMO=1: the sample fixture through the same ingest path. */
export async function ingestDemoFixture(now: Date): Promise<DashboardData> {
  const payload = JSON.parse(await readFile(SAMPLE_FILE, 'utf8')) as { data: RawComplaint[] };
  return ingestComplaints(payload.data, true, now);
}
