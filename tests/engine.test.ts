import { test, expect } from 'bun:test';
import { mkdtemp, rm, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:net';
import { statusReader } from '../src/main/metrics';
import { Engine, queryText } from '../src/main/engine';
import type { View } from '../src/contract';

test('text and magnet searches', () => {
  expect(queryText('  ocean  ')).toBe('ocean');
  expect(queryText('magnet:?dn=blue+sky')).toBe('blue sky');
  expect(queryText('magnet:?xt=urn:sha1:ABCDEFGHIJKLMNOPQRSTUVWXYZ234567&dn=sample')).toBe(
    'urn:sha1:ABCDEFGHIJKLMNOPQRSTUVWXYZ234567',
  );
  expect(() => queryText('magnet:?xl=42')).toThrow();
  expect(() => queryText(' ')).toThrow();
  expect(() => queryText('magnet:?dn=%20%20')).toThrow();
});

async function port() {
  const server = createServer();
  await new Promise<void>((resolve, reject) =>
    server.on('error', reject).listen(0, '127.0.0.1', resolve),
  );
  const address = server.address();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  if (!address || typeof address === 'string') throw Error('No port');
  return address.port;
}
async function waitFor(fn: () => boolean, label: string) {
  const end = Date.now() + 7500;
  while (!fn()) {
    if (Date.now() > end) throw Error('Timeout waiting for ' + label);
    await Bun.sleep(40);
  }
}
test('two local nodes search, transfer and reopen their separate profiles', async () => {
  const root = await mkdtemp(join(tmpdir(), 'gnutonium-ui-'));
  let copied = '';
  let connection: { running: boolean; peers: number } | undefined;
  async function create(name: string) {
    const engine = new Engine(
      join(root, name, 'gnutella.json'),
      {
        openFolder() {},
        copy: (text) => {
          copied = text;
        },
        changed() {},
        connectionChanged() {
          if (name !== 'a') return;
          const { running, peers } = engine.transferStatus();
          connection = { running, peers };
        },
      },
      {
        runtimeConfig: {
          listenHost: '127.0.0.1',
          advertisedHost: '127.0.0.1',
          listenPort: await port(),
          mode: 'ultra',
          enableTls: false,
        },
        collaborators: {
          nat: { discover: async () => [] },
          bootstrapClient: {
            connectBootstrapPeers: async () => ({
              addedPeers: [],
              attemptedPeers: [],
              queriedCaches: [],
              errors: [],
              fetchedFromCaches: false,
            }),
            reportSelfToGWebCaches: async () => ({
              attemptedCaches: [],
              reportedCaches: [],
              errors: [],
            }),
          },
        },
      },
    );
    await engine.initialize();
    return engine;
  }
  const a = await create('a');
  const b = await create('b');
  const view: View = { page: 'Search' };
  const state = () => a.snapshot(view);
  try {
    expect(state().running).toBeFalse();
    await expect(a.act({ type: 'search', value: 'hello' })).rejects.toThrow();
    await expect(
      a.act({ type: 'settings', options: { ...state().options, listenPort: 90000 } }),
    ).rejects.toThrow();
    await a.act({ type: 'settings', options: { ...state().options, downloadQueueSize: 7 } });
    const source = b.snapshot(view);
    await writeFile(join(source.folder, 'moonlight.txt'), 'Hello moon');
    await writeFile(join(source.folder, 'ocean.txt'), 'Ocean');
    await writeFile(join(source.folder, 'sunset.txt'), 'Sunset');
    await a.act({ type: 'mode', mode: 'all' });
    await b.act({ type: 'start' });
    await a.act({ type: 'start' });
    expect(connection).toEqual({ running: true, peers: 0 });
    expect(state().network).toMatchObject({ mode: 'ultra', role: 'ultrapeer' });
    await expect(
      a.act({ type: 'settings', options: { ...state().options, mode: 'auto' } }),
    ).rejects.toThrow('Disconnect');
    await expect(a.act({ type: 'search', value: 'moonlight' })).rejects.toThrow(
      'Waiting for peers',
    );
    expect(state().sessions).toHaveLength(0);
    await expect(
      a.act({
        type: 'settings',
        options: { ...state().options, listenPort: source.options.listenPort },
      }),
    ).rejects.toThrow('Disconnect');
    const address = '127.0.0.1:' + source.options.listenPort;
    const direct = await a.act({ type: 'browse', value: address });
    expect(a.snapshot({ ...view, id: direct.session }).results).toHaveLength(3);
    await a.act({ type: 'close', id: direct.session! });
    await a.act({ type: 'connect', value: '127.0.0.1:' + source.options.listenPort });
    await waitFor(() => state().peers.length > 0, 'local connection');
    expect(connection).toEqual({ running: true, peers: 1 });
    const liveCache = 'https://example.org/new-cache';
    await a.act({ type: 'addCache', value: liveCache });
    expect(state().options.caches).toContain(liveCache);
    expect(state().peers.length).toBeGreaterThan(0);
    view.id = (await a.act({ type: 'search', value: 'moonlight' })).session;
    await waitFor(() => state().results.length > 0, 'query result');
    const number = state().results[0].resultNo;
    const info = a.snapshot({ ...view, inspect: { result: number } }).info;
    expect(info).toMatchObject({
      fileName: 'moonlight.txt',
      resultNo: number,
      queryIdHex: view.id,
    });
    expect(
      a
        .snapshot({ page: 'Activity' })
        .activity.some((e) => e.event === 'PEER_MESSAGE_RECEIVED'),
    ).toBeTrue();
    await a.act({ type: 'magnet', number });
    expect(copied).toContain('moonlight.txt');
    await a.act({ type: 'download', number });
    await waitFor(() => state().jobs[0]?.status === 'complete', 'download');
    expect(await readFile(join(state().folder, 'moonlight.txt'), 'utf8')).toBe('Hello moon');
    const first = view.id!;
    const second = (await a.act({ type: 'search', value: 'ocean' })).session!;
    view.id = first + ',' + second;
    await waitFor(() => state().results.length === 2, 'combined sessions');
    const ocean = state().results.find((r) => r.fileName === 'ocean.txt')!;
    const selected = [String(number), String(ocean.resultNo)];
    const third = (await a.act({ type: 'search', value: 'sunset' })).session!;
    await waitFor(
      () => a.snapshot({ page: 'Search', id: 'all' }).results.length === 3,
      'new hits',
    );
    expect(state().results).toHaveLength(2);
    await a.act({ type: 'batch', kind: 'magnet', ids: [...selected, ...selected] });
    expect(copied.split('\n')).toHaveLength(2);
    expect(copied).not.toContain('sunset');
    await expect(
      a.act({ type: 'batch', kind: 'download', ids: [String(ocean.resultNo), '9000'] }),
    ).rejects.toThrow();
    expect(state().jobs).toHaveLength(1);
    await expect(
      a.act({
        type: 'download',
        number: ocean.resultNo,
        destination: join(state().folder, 'moonlight.txt'),
      }),
    ).rejects.toThrow('unused');
    const custom = join(root, 'ocean copy.txt');
    const run = (line: string) => a.act({ type: 'command', line });
    await run('download ' + ocean.resultNo + ' "' + custom + '"');
    await waitFor(
      () => state().jobs.some((j) => j.fileName === 'ocean.txt' && j.status === 'complete'),
      'custom download',
    );
    expect(await readFile(custom, 'utf8')).toBe('Ocean');
    const sunset = a.snapshot({ ...view, id: third }).results[0];
    await a.act({ type: 'batch', kind: 'download', ids: [String(sunset.resultNo)] });
    await waitFor(
      () => state().jobs.length === 3 && state().jobs.every((j) => j.status === 'complete'),
      'batch download',
    );
    await run('save');
    const jobs = state().jobs;
    expect((await statusReader(state().profile)()).jobs).toHaveLength(3);
    expect(a.snapshot({ ...view, inspect: { job: jobs[0].id } }).info).toHaveProperty(
      'sources',
    );
    expect((await run('info ' + jobs[0].id)).output).toContain('sources');
    await a.act({
      type: 'batch',
      kind: 'remove',
      ids: jobs.filter((j) => j.fileName !== 'moonlight.txt').map((j) => j.id),
    });
    expect(state().jobs.map((j) => j.fileName)).toEqual(['moonlight.txt']);
    await a.act({ type: 'batch', kind: 'close', ids: [first, second] });
    expect(state().sessions.map((s) => s.id)).toEqual([third]);
    await run('clear searches all');
    expect(state().sessions).toHaveLength(0);
    const browseTarget = state().peers[0].browseTarget;
    expect(browseTarget).toBeTruthy();
    view.id = (await a.act({ type: 'browse', value: browseTarget! })).session;
    expect(state().results.some((r) => r.fileName === 'moonlight.txt')).toBeTrue();
    await a.act({ type: 'block', value: '192.0.2.8' });
    await b.act({ type: 'stop' });
    await waitFor(
      () => connection?.running === true && connection.peers === 0,
      'peer disconnect',
    );
    await a.act({ type: 'stop' });
    expect(connection).toEqual({ running: false, peers: 0 });
    expect(state().blocked).toContain('192.0.2.8');
    await a.act({ type: 'unblock', value: '192.0.2.8' });
    expect(state().blocked).toHaveLength(0);
    expect(state().options.downloadQueueSize).toBe(7);
    expect(state().options.caches).toContain(liveCache);
    expect(state().jobs[0].status).toBe('complete');
    await a.act({ type: 'remove', id: state().jobs[0].id });
    expect(state().jobs).toHaveLength(0);
    expect(await readFile(join(state().folder, 'moonlight.txt'), 'utf8')).toBe('Hello moon');
    expect(state().shared).toBe(2);
    await a.act({ type: 'start' });
    expect(state().running).toBeTrue();
  } finally {
    await Promise.all([a.shutdown(), b.shutdown()]);
    await rm(root, { recursive: true, force: true });
  }
}, 30000);

test('each profile has one writer and sends changes only after a reader attaches', async () => {
  const root = await mkdtemp(join(tmpdir(), 'gnutonium-profile-'));
  let changes = 0;
  const create = () =>
    new Engine(join(root, 'gnutella.json'), {
      openFolder() {},
      copy() {},
      changed() {
        changes++;
      },
    });
  const first = create();
  const second = create();
  try {
    await first.initialize();
    try {
      expect(changes).toBe(0);
      await expect(second.initialize()).rejects.toThrow('already using this profile');
      expect(
        first
          .snapshot({ page: 'Activity' })
          .activity.some((entry) => entry.event === 'SHARES_REFRESHED'),
      ).toBeTrue();
      await first.act({ type: 'refresh' });
      expect(changes).toBeGreaterThan(0);
    } finally {
      await first.shutdown();
    }
    await second.initialize();
    await second.shutdown();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('initialization failures release the profile for a retry', async () => {
  const root = await mkdtemp(join(tmpdir(), 'gnutonium-retry-'));
  const file = join(root, 'gnutella.json');
  const engine = new Engine(file, { openFolder() {}, copy() {}, changed() {} });
  try {
    await writeFile(file, '{');
    await expect(engine.initialize()).rejects.toThrow();
    await writeFile(file, '{}');
    await engine.initialize();
    await engine.shutdown();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
