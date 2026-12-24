import { isIPv4 } from 'node:net';
import { isAbsolute, resolve, relative, sep, dirname } from 'node:path';
import { mkdir, realpath } from 'node:fs/promises';
import type { RuntimeConfig } from 'gnutonium';
import { networkModes, type Preferences } from '../contract';

const limits = {
  listenPort: 65535,
  maxTtl: 255,
  maxLeafConnections: 65535,
  downloadQueueSize: 100,
  downloadMaxActivePerHost: 100,
  downloadRetryLimit: 2147483647,
  downloadRetryBackoffSec: 2147483,
  downloadIdleTimeoutMs: 2147483647,
};
const paths = ['dataDir', 'downloadsDir', 'incompleteDownloadsDir'] as const;
export function preferences(c: RuntimeConfig): Preferences {
  const {
    listenHost,
    listenPort,
    advertisedHost,
    advertisedPort,
    mode,
    maxUltrapeerConnections,
    maxLeafConnections,
    maxTtl,
    enableTls,
    dataDir,
    downloadsDir,
    incompleteDownloadsDir,
    downloadQueueSize,
    downloadMaxActivePerHost,
    downloadRetryLimit,
    downloadRetryBackoffSec,
    downloadIdleTimeoutMs,
    verifyDownloads,
    monitorIgnoreEvents,
  } = c;
  const defaultLimit = mode === 'leaf' ? 3 : mode === 'ultra' ? 40 : undefined;
  return {
    listenHost,
    listenPort,
    advertisedHost,
    advertisedPort,
    mode,
    maxUltrapeerConnections:
      c.useDefaultMeshLimit || maxUltrapeerConnections === defaultLimit
        ? undefined
        : maxUltrapeerConnections,
    maxLeafConnections,
    maxTtl,
    enableTls,
    dataDir,
    downloadsDir,
    incompleteDownloadsDir,
    downloadQueueSize,
    downloadMaxActivePerHost,
    downloadRetryLimit,
    downloadRetryBackoffSec,
    downloadIdleTimeoutMs,
    verifyDownloads,
    monitorIgnoreEvents,
    caches: Object.keys(c.gwebCaches.entries),
  };
}
function contains(parent: string, child: string) {
  const part = relative(parent, child);
  return !isAbsolute(part) && part !== '..' && !part.startsWith('..' + sep);
}
export async function validateFolders(options: Preferences, file: string) {
  for (const field of paths) {
    const path = options[field];
    if (!isAbsolute(path)) throw Error('Use an absolute folder path.');
    await mkdir(path, { recursive: true });
  }
  const [data, downloads, partial, profile] = await Promise.all(
    [...paths.map((k) => options[k]), dirname(file)].map((p) => realpath(p)),
  );
  if (
    contains(downloads, data) ||
    contains(downloads, profile) ||
    contains(downloads, partial) ||
    contains(partial, downloads) ||
    contains(partial, profile) ||
    contains(partial, data)
  )
    throw Error(
      'Keep shared files and partial files separate. Neither folder can contain the profile or data directory.',
    );
}
export function settingsPatch(input: Preferences, c: RuntimeConfig, running: boolean) {
  const old = preferences(c);
  const patch: Partial<RuntimeConfig> = {};
  for (const key of Object.keys(limits) as (keyof typeof limits)[]) {
    const value = input[key];
    if (value === old[key]) continue;
    if (!Number.isInteger(value) || value < 1 || value > limits[key])
      throw Error('Invalid ' + key + ' (1–' + limits[key] + ').');
    patch[key] = value;
  }
  if (typeof input.mode !== 'string' || !Object.hasOwn(networkModes, input.mode))
    throw Error('Invalid network mode.');
  if (input.mode !== old.mode) patch.mode = input.mode;
  const limit = input.maxUltrapeerConnections;
  if (limit !== undefined && (!Number.isInteger(limit) || limit < 1 || limit > 65535))
    throw Error('Invalid ultrapeer connection limit (1–65535).');
  if (patch.mode || limit !== old.maxUltrapeerConnections)
    patch.maxUltrapeerConnections = limit;
  for (const key of ['enableTls', 'verifyDownloads'] as const) {
    if (typeof input[key] !== 'boolean') throw Error('Invalid preference.');
    if (input[key] !== old[key]) patch[key] = input[key];
  }
  if (!isIPv4(input.listenHost) || (input.advertisedHost && !isIPv4(input.advertisedHost)))
    throw Error('Enter valid IPv4 addresses.');
  if (
    input.advertisedPort != null &&
    (!Number.isInteger(input.advertisedPort) ||
      input.advertisedPort < 1 ||
      input.advertisedPort > 65535)
  )
    throw Error('Enter a valid advertised port.');
  for (const key of paths) {
    if (!isAbsolute(input[key])) throw Error('Choose absolute folder paths.');
    if (resolve(input[key]) !== resolve(old[key])) patch[key] = resolve(input[key]);
  }
  if (input.listenHost !== old.listenHost) patch.listenHost = input.listenHost;
  if (input.advertisedHost !== old.advertisedHost)
    patch.advertisedHost = input.advertisedHost || undefined;
  if (input.advertisedPort !== old.advertisedPort) patch.advertisedPort = input.advertisedPort;
  if (!running && JSON.stringify(input.caches) !== JSON.stringify(old.caches)) {
    patch.gwebCaches = cacheList(input.caches, c.gwebCaches);
  }
  patch.monitorIgnoreEvents = [
    ...new Set(
      input.monitorIgnoreEvents.map((tag) => tag.trim().toUpperCase()).filter(Boolean),
    ),
  ];
  const restart = [
    'listenHost',
    'listenPort',
    'advertisedHost',
    'advertisedPort',
    'mode',
    'maxUltrapeerConnections',
    'maxLeafConnections',
    'maxTtl',
    'gwebCaches',
    ...paths,
  ].some((k) => k in patch);
  if (running && restart)
    throw Error('Disconnect before changing network, discovery or folder settings.');
  return { patch, restart };
}

export function cacheList(urls: string[], current: RuntimeConfig['gwebCaches']) {
  const entries: RuntimeConfig['gwebCaches']['entries'] = {};
  for (const raw of urls) {
    const text = raw.trim();
    if (!/^https?:\/\//i.test(text) || /\s/.test(text) || !URL.canParse(text))
      throw Error('Enter an HTTP or HTTPS GWebCache URL.');
    const url = new URL(text);
    if (url.username || url.password) throw Error('Cache URLs cannot include credentials.');
    url.hash = '';
    entries[url.href] = current.entries[url.href] ?? {
      status: 'candidate',
      discoveredAt: Math.floor(Date.now() / 1000),
    };
  }
  if (Object.keys(entries).length > 200) throw Error('Keep at most 200 cache URLs.');
  return { entries };
}
