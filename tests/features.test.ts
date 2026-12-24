import { expect, test } from 'bun:test';
import { join, resolve } from 'node:path';
import { mkdtemp, readFile, rm, writeFile, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { History, completions, confirmText } from '../src/view/terminal';
import { suggestions } from '../src/commands';
import { select } from '../src/main/batch';
import { Activity } from '../src/main/activity';
import { Engine } from '../src/main/engine';
import { parseLaunch } from '../src/main/launch';
import { Meter, statusReader } from '../src/main/metrics';
import type { Preferences } from '../src/contract';

test('launch options preserve order and isolate the monitor', () => {
  const base = tmpdir();
  expect(
    parseLaunch(
      ['--config', 'folder/profile.json', '--exec', 'sleep .1', '--exec=save'],
      base,
      '',
    ),
  ).toEqual({
    file: resolve(base, 'folder/profile.json'),
    monitor: false,
    commands: ['sleep .1', 'save'],
  });
  expect(parseLaunch(['status'], base, 'default').monitor).toBeTrue();
  expect(() => parseLaunch(['status', '--exec', 'start'], base, '')).toThrow('read-only');
  expect(() => parseLaunch(['--config'], base, '')).toThrow();
});
test('selectors preserve union order, skip gaps, reject stale explicit items and limit expansion to existing items', () => {
  const items = [
    { id: 'd4', number: 4, status: 'active' },
    { id: 'd1', number: 1, status: 'queued' },
    { id: 'd3', number: 3, status: 'active' },
  ];
  expect(select('downloads', items, 'd4,d1-d999999999,active')).toEqual(['d4', 'd1', 'd3']);
  expect(select('downloads', items, 'active')).toEqual(['d3', 'd4']);
  expect(select('downloads', items, 'failed')).toEqual([]);
  for (const invalid of ['d1,d2', 'd4-d1', 'q1', 'd4,', 'all,d3,d2', 'd3-4'])
    expect(() => select('downloads', items, invalid)).toThrow();
  expect(() => select('downloads', items, 'all', false)).toThrow();
});
test('monitor mode, ignore list and bounded activity', () => {
  const log = new Activity();
  const handshake = {
    type: 'HANDSHAKE_DEBUG',
    at: new Date().toISOString(),
    phase: 'headers',
    direction: 'inbound',
    message: 'hello',
    peer: 'p1',
  } as const;
  expect(log.record(handshake)).toBeFalse();
  log.mode = 'all';
  expect(log.record(handshake)).toBeTrue();
  log.ignore.add('HANDSHAKE_DEBUG');
  expect(log.record(handshake)).toBeFalse();
  log.mode = 'downloads';
  expect(
    log.record({ ...handshake, type: 'MAINTENANCE_ERROR', operation: 'DOWNLOAD_MANAGER' }),
  ).toBeTrue();
  for (let i = 0; i < 600; i++)
    log.add({ at: '', event: 'DOWNLOAD_PROGRESS', detail: String(i) });
  expect(log.entries).toHaveLength(500);
  expect(log.entries[0].detail).toBe('599');
  log.mode = 'off';
  log.add({ at: '', event: 'TEST', detail: '' });
  expect(log.entries[0].detail).toBe('599');
});
test('transfer speed uses current progress and resets across pauses and retries', () => {
  const meter = new Meter();
  const job = {
    id: 'd1',
    fileSize: 2000,
    fileName: 'a',
    status: 'active',
    bytesCompleted: 0,
  } as const;
  expect(meter.measure([job], 0)[0].rate).toBe(0);
  expect(meter.measure([{ ...job, bytesCompleted: 500 }], 500)[0].rate).toBe(1000);
  expect(meter.measure([job], 750)[0].rate).toBe(0);
  meter.measure([{ ...job, status: 'paused' }], 1000);
  expect(meter.measure([{ ...job, bytesCompleted: 750 }], 1500)[0].rate).toBe(0);
});
test('new profiles default to Auto and keep role-based limits across mode changes', async () => {
  const root = await mkdtemp(join(tmpdir(), 'gnutonium-mode-'));
  const file = join(root, 'gnutella.json');
  const engine = new Engine(file, { openFolder() {}, copy() {}, changed() {} });
  const state = () => engine.snapshot({ page: 'Network' });
  const save = (changes: Partial<Preferences>) =>
    engine.act({ type: 'settings', options: { ...state().options, ...changes } });
  const config = async () => (await Bun.file(file).json()).config;
  try {
    await engine.initialize();
    expect(state().options.mode).toBe('auto');
    expect(state().network).toMatchObject({ mode: 'auto', role: 'leaf' });
    expect(state().peerLimit).toBe(3);
    expect((await config()).mode).toBe('auto');
    expect(await config()).not.toHaveProperty('ultrapeer');
    await save({ downloadQueueSize: 7 });
    expect(await config()).not.toHaveProperty('max_ultrapeer_connections');
    await expect(save({ mode: 'ultrapeer' as Preferences['mode'] })).rejects.toThrow(
      'Invalid network mode',
    );
    await expect(save({ maxUltrapeerConnections: 0 })).rejects.toThrow();

    await save({ mode: 'leaf' });
    expect(state().network).toMatchObject({ mode: 'leaf', role: 'leaf' });
    await save({ mode: 'ultra' });
    expect(state().network).toMatchObject({ mode: 'ultra', role: 'ultrapeer' });
    expect(state().peerLimit).toBe(40 + state().options.maxLeafConnections);
    await save({ mode: 'auto' });
    expect(state().peerLimit).toBe(3);
    expect(await config()).not.toHaveProperty('max_ultrapeer_connections');

    await save({ maxUltrapeerConnections: 8 });
    expect(state().peerLimit).toBe(8);
    expect((await config()).max_ultrapeer_connections).toBe(8);
    await save({ maxUltrapeerConnections: undefined });
    expect(state().peerLimit).toBe(3);
    expect(await config()).not.toHaveProperty('max_ultrapeer_connections');
  } finally {
    await engine.shutdown();
    await rm(root, { recursive: true, force: true });
  }
});

test('advanced preferences, read-only monitoring, commands and switching profiles', async () => {
  const root = await mkdtemp(join(tmpdir(), 'gnutonium-controls-'));
  const primary = join(root, 'a', 'gnutella.json'),
    other = join(root, 'b', 'gnutella.json');
  const host = { openFolder() {}, copy() {}, changed() {} };
  const a = new Engine(primary, host),
    b = new Engine(other, host);
  const state = () => a.snapshot({ page: 'Settings' });
  const run = (line: string) => a.act({ type: 'command', line });
  try {
    await a.initialize();
    const identity = state().identity;
    const options: Preferences = {
      ...state().options,
      listenPort: 32123,
      listenHost: '127.0.0.1',
      advertisedHost: '192.0.2.1',
      advertisedPort: 32124,
      mode: 'ultra',
      maxTtl: 5,
      maxLeafConnections: 24,
      maxUltrapeerConnections: 4,
      downloadMaxActivePerHost: 2,
      downloadRetryLimit: 4,
      downloadRetryBackoffSec: 15,
      downloadIdleTimeoutMs: 25000,
      monitorIgnoreEvents: ['PONG'],
      caches: ['https://example.org/cache'],
      dataDir: join(root, 'queue'),
      downloadsDir: join(root, 'shared'),
      incompleteDownloadsDir: join(root, 'partial'),
    };
    await a.act({ type: 'settings', options });
    expect(state().options).toEqual(options);
    for (const patch of [
      { maxTtl: 256 },
      { downloadsDir: root },
      { incompleteDownloadsDir: join(root, 'shared', 'part') },
      { caches: ['file:///tmp'] },
      { listenHost: 'not an address' },
      { advertisedPort: 99999 },
    ]) {
      await expect(
        a.act({ type: 'settings', options: { ...options, ...patch } }),
      ).rejects.toThrow();
    }
    await writeFile(join(options.downloadsDir, 'local.txt'), 'local');
    await run('rescan');
    await run('save');
    const before = await stat(primary);
    const observed = await statusReader(primary)();
    expect(observed.shared).toBe(1);
    expect(observed.libraryBytes).toBe(5);
    expect((await stat(primary)).mtimeMs).toBe(before.mtimeMs);
    expect(suggestions('mon', state())).toEqual(['monitor']);
    expect(suggestions('pause a', state())).toContain('pause active');
    expect(completions('status\nmon all', 10, state())[0]).toMatchObject({
      text: 'status\nmonitor all',
      cursor: 14,
    });
    const terminal = (line: string) => a.act({ type: 'command', line, terminal: true });
    const status = (await terminal('status')).output;
    expect(status).toContain('0 connected');
    expect(status).toContain('ultrapeer');
    expect(status).toContain('manual selection');
    expect((await terminal('shares')).output).toContain('local.txt');
    expect((await terminal('downloads')).output).toBe('No matching downloads.');
    const stats = JSON.parse((await run('status')).output!);
    expect(stats).toHaveProperty('knownPeers');
    expect(stats.network).toMatchObject({ mode: 'ultra', role: 'ultrapeer' });
    const beforeCommand = state().activitySequence;
    await terminal('rescan');
    const screen = a.snapshot({ page: 'Search', completing: true });
    expect(screen.activitySequence).toBeGreaterThan(beforeCommand);
    expect(screen.activity[0].event).toBe('SHARES_REFRESHED');
    await run('monitor downloads');
    expect(state().mode).toBe('downloads');
    expect((await run('shares')).output).toContain('local.txt');
    expect((await run('sleep .001')).output).toContain('Waited');
    const waiting = run('sleep 90');
    await Bun.sleep(10);
    a.cancelWait();
    await expect(waiting).rejects.toThrow('Stopped');
    await expect(run('clear all')).rejects.toThrow('Choose');
    await expect(run('info all')).rejects.toThrow();
    await expect(run('sleep -1')).rejects.toThrow();
    await b.initialize();
    try {
      await expect(a.act({ type: 'profile', file: other })).rejects.toThrow('already using');
    } finally {
      await b.shutdown();
    }
    expect(state().identity).toBe(identity);
    await a.act({ type: 'profile', file: other });
    expect(state().identity).not.toBe(identity);
    await a.act({ type: 'profile', file: '' });
    expect(state().profile).toBe(primary);
    expect(state().options).toEqual(options);
    expect(JSON.parse(await readFile(primary, 'utf8')).config.max_ttl).toBe(5);
  } finally {
    await a.shutdown();
    await rm(root, { recursive: true, force: true });
  }
});

test('history restores the draft and skips adjacent duplicates', () => {
  const history = new History();
  history.record('status');
  history.record('status');
  history.record('peers');
  expect(history.move(-1, 'unfinished')).toBe('peers');
  expect(history.move(-1, 'peers')).toBe('status');
  expect(history.move(-1, 'status')).toBe('status');
  expect(history.move(1, 'status')).toBe('peers');
  expect(history.move(1, 'peers')).toBe('unfinished');
  expect(new History().move(-1, 'new profile')).toBe('new profile');
});
test('terminal prompts for destructive lines in a queue', () => {
  expect(confirmText(['status', 'queries'])).toBe('');
  expect(confirmText(['status', 'clear'])).toContain('searches');
  expect(confirmText(['clear 0123456789abcdef0123456789abcdef'])).toContain('searches');
  expect(confirmText(['clear "q2"'])).toContain('searches');
  expect(confirmText(['REMOVE d1', 'exit'])).toContain('unfinished');
  expect(confirmText(['clear downloads failed', 'quit'])).toContain('Quit');
});

test('adding a GWebCache preserves the list and survives a profile restart', async () => {
  const root = await mkdtemp(join(tmpdir(), 'gnutonium-cache-'));
  const file = join(root, 'gnutella.json');
  const create = () => new Engine(file, { openFolder() {}, copy() {}, changed() {} });
  const engine = create();
  const url = 'https://example.org/gwc?net=gnutella';
  try {
    await engine.initialize();
    const original = engine.snapshot({ page: 'Settings' }).options.caches;
    try {
      await engine.act({ type: 'addCache', value: url + '#test' });
      for (const value of [
        'ftp://example.org/cache',
        'https://name:pass@example.org',
        'not a URL',
        '',
      ])
        await expect(engine.act({ type: 'addCache', value })).rejects.toThrow();
      await expect(engine.act({ type: 'addCache', value: url })).rejects.toThrow(
        'already saved',
      );
      expect(engine.snapshot({ page: 'Settings' }).options.caches).toEqual([url, ...original]);
    } finally {
      await engine.shutdown();
    }
    const next = create();
    await next.initialize();
    try {
      expect(next.snapshot({ page: 'Settings' }).options.caches).toEqual([url, ...original]);
      const saved = JSON.parse(await readFile(file, 'utf8')).config.gwebcaches[url];
      expect(saved.status).toBe('candidate');
      expect(saved.discoveredAt).toBeLessThanOrEqual(Date.now() / 1000);
    } finally {
      await next.shutdown();
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
