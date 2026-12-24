import { statuses, type Snapshot } from './contract';

export const commands = [
  'help',
  'status',
  'peers',
  'shares',
  'queries',
  'results',
  'downloads',
  'info',
  'query',
  'search',
  'browse',
  'connect',
  'blocked',
  'block',
  'unblock',
  'download',
  'magnet',
  'pause',
  'resume',
  'remove',
  'clear',
  'rescan',
  'monitor',
  'save',
  'start',
  'stop',
  'sleep',
  'quit',
  'exit',
];
export const modes = ['summary', 'all', 'downloads', 'off'] as const;
export function suggestions(line: string, s: Snapshot) {
  const words = line.trimStart().toLowerCase().split(/\s+/);
  const cmd = words[0];
  const suffix = line.match(/[^\s,-]*$/)?.[0] ?? '';
  const queries = s.sessions
    .map((q) => q.number)
    .sort((a, b) => a - b)
    .map((n) => 'q' + n);
  const jobs = s.jobs.map((j) => j.id).sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)));
  let options: string[] = [];
  if (words.length === 1) options = commands;
  else if (cmd === 'monitor') options = [...modes, 'on'];
  else if (cmd === 'browse')
    options = s.peers.flatMap((p) => (p.browseTarget ? [p.key, p.browseTarget] : [p.key]));
  else if (cmd === 'unblock') options = s.blocked;
  else if (cmd === 'results' || (cmd === 'clear' && words[1] === 'searches'))
    options = [...queries, 'active', 'failed', 'complete', 'all'];
  else if (['downloads', 'resume', 'pause', 'remove', 'clear'].includes(cmd))
    options = [
      ...(cmd === 'clear' && words.length === 2
        ? ['searches', 'downloads', ...queries]
        : ['all']),
      ...statuses,
      ...jobs,
    ];
  else if (['info', 'download', 'magnet'].includes(cmd))
    options = [
      ...(cmd === 'info' ? [...jobs, ...statuses] : []),
      ...[...(s.resultNumbers ?? s.results.map((r) => r.resultNo))]
        .sort((a, b) => a - b)
        .map(String),
    ];
  const range = line.match(/\b([qd]?)(\d+)\s*-\s*[qd]?\d*$/i);
  if (range)
    options = options.filter(
      (candidate) =>
        candidate.toLowerCase().startsWith(range[1].toLowerCase()) &&
        Number(candidate.slice(range[1].length)) >= Number(range[2]),
    );
  return [...new Set(options)]
    .filter((o) => o.toLowerCase().startsWith(suffix.toLowerCase()))
    .map((o) => line.slice(0, line.length - suffix.length) + o);
}
