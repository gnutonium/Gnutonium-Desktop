import { buildMagnetUri, type GnutellaServent } from 'gnutonium';
import { statuses, type Batch, type Reply } from '../contract';

type Domain = 'searches' | 'downloads' | 'results';
type Target = { id: string; number: number; status?: string };
export function targets(node: GnutellaServent, domain: Domain): Target[] {
  switch (domain) {
    case 'searches':
      return node.getSearches();
    case 'downloads':
      return node
        .getDownloadJobs()
        .map((j) => ({ id: j.id, number: Number(j.id.slice(1)), status: j.status }));
    case 'results':
      return node
        .getSearches()
        .flatMap((s) =>
          node.getResults(s.id).map((r) => ({ id: String(r.resultNo), number: r.resultNo })),
        );
  }
}
export function select(domain: Domain, items: Target[], expression: string, allowAll = true) {
  const prefix = domain === 'results' ? '' : domain === 'downloads' ? 'd' : 'q';
  const ordered = [...items].sort((a, b) => a.number - b.number);
  const ids = new Set<string>();
  const states: readonly string[] =
    domain === 'results'
      ? []
      : domain === 'searches'
        ? ['active', 'complete', 'failed']
        : statuses;
  for (const raw of expression.split(',')) {
    const member = raw.trim().toLowerCase();
    const exact = domain === 'searches' && items.find((i) => i.id === raw.trim());
    if (exact) {
      ids.add(exact.id);
      continue;
    }
    if (states.includes(member) || (member === 'all' && allowAll && domain !== 'results')) {
      for (const item of ordered)
        if (member === 'all' || item.status === member) ids.add(item.id);
      continue;
    }
    const parts = member.split('-');
    const nums = parts.map((p) =>
      p.startsWith(prefix) && /^[1-9]\d*$/.test(p.slice(prefix.length))
        ? Number(p.slice(prefix.length))
        : NaN,
    );
    if (parts.length > 2 || !nums.every(Number.isSafeInteger) || nums[1] < nums[0])
      throw Error('Invalid ' + domain + ' selector: ' + raw);
    const found = ordered.filter(
      (i) => i.number >= nums[0] && i.number <= (nums[1] ?? nums[0]),
    );
    if (parts.length === 1 && !found.length) throw Error('Unknown target ' + member);
    found.forEach((i) => ids.add(i.id));
  }
  return [...ids];
}

export function domainFor(kind: Batch['kind']): Domain {
  return kind === 'close'
    ? 'searches'
    : kind === 'magnet' || kind === 'download'
      ? 'results'
      : 'downloads';
}
export async function batch(
  node: GnutellaServent,
  { kind, ids }: Batch,
  copy: (text: string) => void,
): Promise<Reply> {
  const unique = [...new Set(ids)];
  const valid = new Set(targets(node, domainFor(kind)).map((i) => i.id));
  if (unique.some((id) => !valid.has(id)))
    throw Error('The selection changed. Review it and try again.');
  if (!unique.length) return { message: 'No matching items' };
  if (kind === 'magnet') {
    const links = unique.map((id) => buildMagnetUri(node.getResult(Number(id)))).join('\n');
    copy(links);
    return { message: 'Copied ' + unique.length + ' magnet links', output: links };
  }
  const failed: string[] = [],
    errors: string[] = [];
  const jobs = new Map(node.getDownloadJobs().map((j) => [j.id, j.status]));
  let skipped = 0,
    created = 0;
  for (const id of unique) {
    try {
      if (kind === 'close') node.clearResults(id);
      else if (kind === 'download') {
        const job = await node.queueDownloadResult(Number(id));
        if (!jobs.has(job.id)) created++;
        jobs.set(job.id, job.status);
      } else if (kind === 'remove') await node.removeDownload(id);
      else if (
        jobs.get(id) === 'complete' ||
        jobs.get(id) === 'verifying' ||
        (kind === 'pause' && jobs.get(id) === 'paused') ||
        (kind === 'resume' && jobs.get(id) === 'active')
      )
        skipped++;
      else if (kind === 'pause') await node.pauseDownload(id);
      else await node.resumeDownload(id);
    } catch (error) {
      failed.push(id);
      errors.push(id + ' · ' + String(error));
    }
  }
  const done = unique.length - failed.length - skipped;
  const message = [
    kind === 'download' ? done + ' results · ' + created + ' new jobs' : done + ' updated',
    skipped ? skipped + ' unchanged' : '',
    failed.length ? failed.length + ' failed · ' + errors[0] : '',
  ]
    .filter(Boolean)
    .join(' · ');
  return { message, failed, output: [message, ...errors].join('\n') };
}
