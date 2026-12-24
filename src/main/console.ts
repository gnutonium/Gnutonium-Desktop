import { resolve } from 'node:path';
import type { GnutellaServent } from 'gnutonium';
import { commands, modes } from '../commands';
import type { Action, BatchKind, Mode, Reply } from '../contract';
import { domainFor, select, targets } from './batch';

function tokens(line: string) {
  const args: string[] = [];
  let quote = '',
    word = '',
    started = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '\\' && quote !== "'" && /[\s"'\\]/.test(line[i + 1] ?? '')) {
      word += line[++i];
      started = true;
    } else if (quote) {
      if (ch === quote) quote = '';
      else word += ch;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
      started = true;
    } else if (/\s/.test(ch)) {
      if (started) args.push(word);
      word = '';
      started = false;
    } else {
      word += ch;
      started = true;
    }
  }
  if (quote) throw Error('Close the quotation mark.');
  if (started) args.push(word);
  return args;
}

const help = [
  'Commands · Tab completes names and targets. Use one command per line.',
  commands.join('  '),
  'Examples: query piano  •  results q1,q3  •  info 1  •  download 1-3,7  •  browse p1',
  'download 2 "/path/to/new file"  •  pause active  •  resume failed  •  monitor downloads',
  'clear searches all  •  remove d2-d4  •  sleep 1.5  •  save',
  'Select results by number, searches by q number or full ID, and downloads by d number.',
  'Use commas, ascending ranges, or a state. Bare clear discards all searches.',
  'Search states: active, complete, failed. Download states also include queued, paused, verifying and verification_failed.',
  'Use start to connect and stop to disconnect. Use monitor all, downloads, summary or off.',
  'Removing a download deletes its unfinished file. Completed files are kept.',
].join('\n');
export async function command(
  line: string,
  node: GnutellaServent,
  run: (action: Action) => Promise<Reply>,
  mode: Mode,
  signal: AbortSignal,
  terminal = false,
): Promise<Reply> {
  const [name, ...args] = tokens(line.trim());
  const cmd = name?.toLowerCase();
  if (!/^[a-z]+(?:\s|$)/i.test(line.trim())) throw Error('Enter a command name first.');
  const text = args.join(' ');
  const output = (data: unknown) => ({
    output: typeof data === 'string' ? data : JSON.stringify(data, null, 2),
  });
  if (!commands.includes(cmd)) throw Error('Unknown command. Type help to list commands.');
  if (
    [
      'help',
      'status',
      'queries',
      'shares',
      'peers',
      'blocked',
      'start',
      'stop',
      'save',
      'rescan',
      'exit',
      'quit',
    ].includes(cmd) &&
    args.length
  )
    throw Error('Unexpected arguments.');
  switch (cmd) {
    case 'help':
      return output(help);
    case 'status': {
      const stats = node.getStatus();
      const network = node.getNetworkStatus();
      return output(
        terminal
          ? [
              'Mode       ' + network.mode,
              'Role       ' + network.role + (network.reason ? ' · ' + network.reason : ''),
              'Inbound    ' + network.reachability,
              'Peers      ' + stats.peers + ' connected / ' + stats.knownPeers + ' known',
              'Library    ' + stats.shares + ' shared files',
              'Searches   ' +
                node.getSearches().length +
                ' open / ' +
                stats.results +
                ' results',
              'Downloads  ' + node.getDownloadJobs().length + ' jobs',
              'Monitor    ' + mode,
            ].join('\n')
          : { ...stats, network },
      );
    }
    case 'queries': {
      const rows = node.getSearches().map((s) => ({ ...s, handle: 'q' + s.number }));
      return output(
        terminal
          ? rows
              .map(
                (q) =>
                  q.handle + '  ' + q.status + '  ' + q.resultCount + ' results  ' + q.search,
              )
              .join('\n') || 'No open searches.'
          : rows,
      );
    }
    case 'peers': {
      const rows = node.getPeers();
      return output(
        terminal
          ? rows
              .map((p) =>
                [
                  p.key,
                  p.remoteLabel,
                  p.role,
                  p.outbound ? 'outbound' : 'inbound',
                  p.tls ? 'TLS' : '',
                  p.compression ? 'compressed' : '',
                  p.userAgent,
                ]
                  .filter(Boolean)
                  .join('  '),
              )
              .join('\n') || 'No connected peers.'
          : rows,
      );
    }
    case 'blocked': {
      const rows = node.getBlockedIps();
      return output(terminal ? rows.join('\n') || 'No blocked addresses.' : rows);
    }
    case 'shares': {
      const rows = node
        .getShares()
        .map(({ index, rel, size, sha1Urn }) => ({ index, rel, size, sha1Urn }));
      return output(
        terminal
          ? rows
              .map((s) =>
                [s.index, s.rel, s.size + ' bytes', s.sha1Urn].filter(Boolean).join('  '),
              )
              .join('\n') || 'No shared files.'
          : rows,
      );
    }
    case 'quit':
    case 'exit':
      return { quit: true };
    case 'save':
    case 'start':
    case 'stop':
      return run({ type: cmd });
    case 'rescan':
      return run({ type: 'refresh' });
    case 'sleep': {
      const seconds = Number(text);
      if ((text && !/^(?:\d+\.?\d*|\.\d+)$/.test(text)) || seconds * 1000 > 2147483647)
        throw Error('Invalid delay.');
      await new Promise<void>((resolve, reject) => {
        if (signal.aborted) return reject(Error('Stopped'));
        const cancel = () => {
          clearTimeout(timer);
          reject(Error('Stopped'));
        };
        const timer = setTimeout(() => {
          signal.removeEventListener('abort', cancel);
          resolve();
        }, seconds * 1000);
        signal.addEventListener('abort', cancel, { once: true });
      });
      return output('Waited ' + seconds + ' seconds');
    }
    case 'monitor': {
      const chosen = text.toLowerCase() || (mode === 'off' ? 'all' : 'off');
      const value = chosen === 'on' ? 'all' : modes.find((m) => m === chosen);
      if (!value) throw Error('Choose all, downloads, summary or off.');
      await run({ type: 'mode', mode: value });
      return { message: 'Monitor ' + value };
    }
    case 'block':
    case 'unblock':
    case 'connect':
    case 'browse':
      if (args.length !== 1) throw Error('Enter one address.');
      return run({
        type: cmd,
        value: cmd === 'browse' && /^p\d+$/i.test(text) ? text.toLowerCase() : text,
      });
    case 'query':
    case 'search':
      return run({ type: 'search', value: text });
  }
  const explicit =
    cmd === 'clear' && ['downloads', 'searches'].includes(args[0]?.toLowerCase())
      ? args.shift()!.toLowerCase()
      : undefined;
  let expr = args.shift() ?? '';
  while (args.length && (/[-,]$/.test(expr) || /^[-,]/.test(args[0]))) expr += args.shift();
  expr = expr.replace(/\s*([,-])\s*/g, '$1');
  if (args.length > (cmd === 'download' ? 1 : 0)) throw Error('Unexpected arguments.');
  if (cmd === 'clear' && !explicit && expr.toLowerCase().split(',').includes('all'))
    throw Error('Choose clear searches all or clear downloads all.');
  const clearSearch = explicit
    ? explicit === 'searches'
    : !expr ||
      /^q\d/i.test(expr) ||
      node.getSearches().some((s) => s.id === expr.split(',')[0]);
  const kind = cmd === 'clear' ? (clearSearch ? 'close' : 'remove') : (cmd as BatchKind);
  const domain =
    cmd === 'info'
      ? /^\d/.test(expr)
        ? 'results'
        : 'downloads'
      : cmd === 'results'
        ? 'searches'
        : cmd === 'downloads'
          ? 'downloads'
          : domainFor(kind);
  const defaultAll =
    cmd === 'results' || cmd === 'downloads' || (cmd === 'clear' && !explicit);
  const ids = select(
    domain,
    targets(node, domain),
    expr || (defaultAll ? 'all' : ''),
    cmd !== 'info',
  );
  if (cmd === 'results') {
    const rows = ids.flatMap((id) => node.getResults(id));
    return output(
      terminal
        ? rows
            .map(
              (hit) =>
                '#' +
                hit.resultNo +
                '  ' +
                hit.fileName +
                '  ' +
                hit.fileSize +
                ' bytes  ' +
                hit.remoteHost +
                ':' +
                hit.remotePort,
            )
            .join('\n') || 'No matching results.'
        : rows,
    );
  }
  if (cmd === 'info' || cmd === 'downloads') {
    const jobs = node.getDownloadJobs();
    if (terminal && cmd === 'downloads') {
      const byId = new Map(jobs.map((j) => [j.id, j]));
      return output(
        ids
          .map((id) => {
            const job = byId.get(id)!;
            return [
              id,
              job.status,
              job.bytesCompleted + '/' + job.fileSize + ' bytes',
              job.fileName,
            ].join('  ');
          })
          .join('\n') || 'No matching downloads.',
      );
    }
    return output(
      ids.map((id) =>
        domain === 'results' ? node.getResult(Number(id)) : jobs.find((j) => j.id === id),
      ),
    );
  }
  if (cmd === 'download' && args.length) {
    if (!args[0] || ids.length !== 1) throw Error('A destination requires a single result.');
    return run({
      type: 'download',
      number: Number(ids[0]),
      destination: resolve(process.env.GNUTONIUM_CWD || process.cwd(), args[0]),
    });
  }
  return run({ type: 'batch', kind, ids });
}
