import { readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { loadDoc, type DownloadJob } from 'gnutonium';
import { statuses, type Job, type Stats } from '../contract';

type Sample = { at: number; bytes: number };
type Progress = Pick<
  DownloadJob,
  'id' | 'fileName' | 'fileSize' | 'status' | 'bytesCompleted' | 'error'
>;
export class Meter {
  private samples = new Map<string, Sample[]>();
  measure(jobs: Progress[], now = performance.now()): Job[] {
    const active = new Set<string>();
    const rows = jobs.map(({ id, fileName, fileSize, status, bytesCompleted, error }) => {
      let rate = 0;
      if (status === 'active') {
        active.add(id);
        let points = this.samples.get(id) ?? [];
        if (points.length && bytesCompleted < points.at(-1)!.bytes) points = [];
        if (!points.length || now - points.at(-1)!.at >= 300)
          points.push({ at: now, bytes: bytesCompleted });
        while (points.length > 1 && now - points[0].at > 5000) points.shift();
        this.samples.set(id, points);
        const span = now - points[0].at;
        if (span >= 300)
          rate = Math.max(0, Math.round((1000 * (bytesCompleted - points[0].bytes)) / span));
      }
      return {
        id,
        fileName,
        fileSize,
        status,
        bytesCompleted: status === 'complete' ? fileSize : bytesCompleted,
        error,
        rate,
      };
    });
    for (const id of this.samples.keys()) if (!active.has(id)) this.samples.delete(id);
    return rows.sort((a, b) => statuses.indexOf(a.status) - statuses.indexOf(b.status));
  }
}
async function manifest(file: string, field: string): Promise<unknown[]> {
  try {
    const value = JSON.parse(await readFile(file, 'utf8'));
    if (value?.version !== 1 || !Array.isArray(value[field]))
      throw Error('Unsupported profile data in ' + file);
    return value[field];
  } catch (e) {
    if (e instanceof Error && 'code' in e && e.code === 'ENOENT') return [];
    throw e;
  }
}
function validSize(n: unknown): n is number {
  return typeof n === 'number' && Number.isSafeInteger(n) && n >= 0;
}
function savedJob(item: unknown): item is DownloadJob {
  if (!item || typeof item !== 'object') return false;
  const job = item as Partial<DownloadJob>;
  return (
    typeof job.id === 'string' &&
    typeof job.fileName === 'string' &&
    validSize(job.fileSize) &&
    validSize(job.bytesCompleted) &&
    !!job.status &&
    statuses.includes(job.status) &&
    typeof job.incompletePath === 'string' &&
    (job.error == null || typeof job.error === 'string')
  );
}
export function statusReader(profile: string) {
  const meter = new Meter();
  return async (): Promise<Stats> => {
    const doc = await loadDoc(profile, { readOnly: true });
    const { dataDir } = doc.config;
    const [jobs, files] = await Promise.all([
      manifest(join(dataDir, 'downloads.json'), 'jobs'),
      manifest(join(dataDir, 'share-index.json'), 'files'),
    ]);
    const rows = await Promise.all(
      jobs.map(async (value) => {
        if (!savedJob(value)) throw Error('Invalid saved download.');
        if (value.status === 'active') {
          try {
            const info = await stat(value.incompletePath);
            if (info.isFile()) value.bytesCompleted = Math.min(value.fileSize, info.size);
          } catch {}
        }
        return value;
      }),
    );
    let libraryBytes = 0;
    for (const file of files) {
      if (!file || typeof file !== 'object' || !('size' in file) || !validSize(file.size))
        throw Error('Invalid share index.');
      libraryBytes += file.size;
    }
    return { profile, jobs: meter.measure(rows), shared: files.length, libraryBytes };
  };
}
