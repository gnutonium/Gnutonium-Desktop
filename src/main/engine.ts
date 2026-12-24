import { lstat, realpath, mkdir } from 'node:fs/promises';
import { dirname, resolve, isAbsolute } from 'node:path';
import { lockProfile } from './profile';
import {
  GnutellaServent,
  buildMagnetUri,
  loadDoc,
  writeDoc,
  parseMagnetUri,
  type GnutellaEvent,
  type RuntimeConfig,
  type GnutellaServentOptions,
} from 'gnutonium';
import { cacheList, preferences, settingsPatch, validateFolders } from './settings';
import { Meter } from './metrics';
import { Activity } from './activity';
import { batch } from './batch';
import { command } from './console';
import {
  selectedSearches,
  type Action,
  type Reply,
  type Snapshot,
  type View,
} from '../contract';

type Host = {
  openFolder: (path: string) => void | Promise<void>;
  copy: (text: string) => void;
  monitorWindow?: (file: string) => void;
  changed: () => void;
  connectionChanged?: () => void;
};
export function queryText(value: string) {
  const text = value.trim();
  if (!text || text.length > 2048 || /[\x00-\x1f]/.test(text))
    throw Error('Enter a search term or a magnet link.');
  if (!/^magnet:/i.test(text)) return text;
  const magnet = parseMagnetUri(text);
  const query = magnet?.sha1Urn || magnet?.search?.trim();
  if (!query || /[\x00-\x1f]/.test(query))
    throw Error('This magnet needs a SHA1 hash or a search term.');
  return query;
}

export class Engine {
  private node!: GnutellaServent;
  private lifecycle: 'offline' | 'starting' | 'running' = 'offline';
  private get running() {
    return this.lifecycle === 'running';
  }
  private locks = new Map<string, () => void>();
  private hasReader = false;
  private activity = new Activity();
  private meter = new Meter();
  private libraryBytes = 0;
  private abort = new AbortController();

  private defaultFile: string;
  private pending: Promise<unknown> = Promise.resolve();
  private closing = false;
  constructor(
    private file: string,
    private host: Host,
    private options: GnutellaServentOptions = {},
  ) {
    this.defaultFile = file;
  }

  async initialize() {
    await this.loadNode();
  }

  private async loadNode() {
    const next = new Map<string, () => void>();
    const retain = async (directory: string) => {
      await mkdir(directory, { recursive: true });
      const key = await realpath(directory);
      if (!next.has(key)) next.set(key, this.locks.get(key) ?? (await lockProfile(key)));
    };
    let node: GnutellaServent;
    try {
      await retain(dirname(this.file));
      const doc = await loadDoc(this.file);
      node = new GnutellaServent(this.file, doc, {
        ...this.options,
        onEvent: (event) => this.event(event),
      });
      const config = node.config();
      await validateFolders(preferences(config), this.file);
      await retain(config.dataDir);
      await node.refreshShares();
      await node.save();
    } catch (error) {
      for (const [key, release] of next) if (!this.locks.has(key)) release();
      throw error;
    }
    for (const [key, release] of this.locks) if (!next.has(key)) release();
    this.locks = next;
    this.node = node;
    this.meter = new Meter();
    this.libraryBytes = node.getShares().reduce((sum, file) => sum + file.size, 0);
    this.activity.ignore = new Set(node.config().monitorIgnoreEvents);
  }

  private async switchProfile(file: string) {
    if (this.running) throw Error('Disconnect before opening a different profile.');
    const next = resolve(file || this.defaultFile);
    if (next === this.file) return;
    if (file) {
      const raw = await Bun.file(file).json();
      if (!raw?.config || !raw?.state) throw Error('Choose a Gnutonium configuration file.');
    }
    const previous = this.file;
    const log = this.activity;
    try {
      await this.node.stop();
      this.file = next;
      this.activity = new Activity();
      await this.loadNode();
    } catch (error) {
      this.file = previous;
      this.activity = log;
      await this.loadNode();
      throw error;
    }
  }

  private notify() {
    if (this.hasReader && !this.closing) this.host.changed();
  }

  private event(event: GnutellaEvent) {
    if (event.type === 'SHARES_REFRESHED' && this.node)
      this.libraryBytes = this.node.getShares().reduce((sum, file) => sum + file.size, 0);
    const peerChanged = event.type === 'PEER_CONNECTED' || event.type === 'PEER_DROPPED';
    if (peerChanged && this.running) this.host.connectionChanged?.();
    const logged = this.activity.record(event);
    if (
      logged ||
      peerChanged ||
      event.type === 'QUERY_RESULT' ||
      event.type === 'SHARES_REFRESHED' ||
      event.type.startsWith('DOWNLOAD_')
    )
      this.notify();
  }

  transferStatus() {
    return {
      running: this.lifecycle !== 'offline',
      peers: this.running ? this.node.getStatus().peers : 0,
      jobs: this.meter.measure(this.node.getDownloadJobs()),
    };
  }

  snapshot({ page, id, inspect, completing }: View): Snapshot {
    this.hasReader = true;
    const node = this.node;
    const c = node.config(),
      sessions = node.getSearches(),
      status = node.getStatus();
    const jobs = node.getDownloadJobs();
    const results =
      page === 'Search'
        ? selectedSearches(sessions, id).flatMap((s) => node.getResults(s.id))
        : [];
    return {
      running: this.running,
      profile: this.file,
      identity: node.getServentIdHex(),
      mode: this.activity.mode,
      network: node.getNetworkStatus(),
      totalResults: status.results,
      peerLimit: c.maxConnections,
      peers: node.getPeers(),
      known: status.knownPeers,
      blocked: node.getBlockedIps(),
      sessions,
      folder: c.downloadsDir,
      options: preferences(c),
      resultsId: id,
      resultNumbers: completing
        ? sessions.flatMap((s) => node.getResults(s.id).map((hit) => hit.resultNo))
        : undefined,
      results: results.map(
        ({
          resultNo,
          fileName,
          fileSize,
          remoteHost,
          remotePort,
          busy,
          sha1Urn,
          queryIdHex,
        }) => ({
          resultNo,
          fileName,
          fileSize,
          remoteHost,
          remotePort,
          busy,
          sha1Urn,
          queryIdHex,
        }),
      ),
      info:
        inspect &&
        ('job' in inspect
          ? jobs.find((job) => job.id === inspect.job)
          : results.find((hit) => hit.resultNo === inspect.result)),
      jobs: this.meter.measure(jobs),
      shared: status.shares,
      libraryBytes: this.libraryBytes,
      shares:
        page === 'Library'
          ? node.getShares().map(({ index, name, rel, size, sha1Urn }) => ({
              index,
              name,
              rel,
              size,
              sha1Urn,
            }))
          : [],
      activitySequence: this.activity.sequence,
      activity: page === 'Activity' || completing ? this.activity.entries.slice() : [],
    };
  }

  cancelWait() {
    this.abort.abort();
    this.abort = new AbortController();
  }

  act(action: Action): Promise<Reply> {
    if (this.closing) return Promise.reject(Error('Closing Gnutonium.'));
    const next = this.pending.then(() => {
      if (this.closing) throw Error('Closing Gnutonium.');
      return this.execute(action);
    });
    this.pending = next.catch(() => {});
    return next;
  }

  async shutdown() {
    this.closing = true;
    this.cancelWait();
    try {
      await this.pending;
      await this.node.stop();
    } finally {
      for (const release of this.locks.values()) release();
      this.locks.clear();
    }
  }

  private async applyLiveSettings(patch: Partial<RuntimeConfig>, previous: RuntimeConfig) {
    this.node.updateRuntimeConfig(patch);
    try {
      await this.node.save();
    } catch (error) {
      this.node.updateRuntimeConfig(previous);
      throw error;
    }
  }

  private async execute(action: Action): Promise<Reply> {
    const node = this.node;
    switch (action.type) {
      case 'start':
        if (this.running) break;
        this.lifecycle = 'starting';
        this.host.connectionChanged?.();
        try {
          await node.start();
          this.lifecycle = 'running';
        } catch (error) {
          this.lifecycle = 'offline';
          await node.stop();
          await this.loadNode();
          throw error;
        } finally {
          this.host.connectionChanged?.();
        }
        break;
      case 'stop':
        if (this.running) {
          this.lifecycle = 'offline';
          this.host.connectionChanged?.();
          await node.stop();
          this.activity.add({
            event: 'DISCONNECTED',
            at: new Date().toISOString(),
            detail: '',
          });
          await this.loadNode();
        }
        break;
      case 'addCache': {
        if (this.running) await node.save();
        const previous = node.config();
        const urls = Object.keys(previous.gwebCaches.entries);
        const gwebCaches = cacheList([action.value, ...urls], previous.gwebCaches);
        if (Object.keys(gwebCaches.entries).length === urls.length)
          throw Error('This GWebCache is already saved.');
        await this.applyLiveSettings({ gwebCaches }, previous);
        return { message: 'GWebCache saved' };
      }
      case 'settings': {
        const previous = node.config();
        const { patch, restart } = settingsPatch(action.options, previous, this.running);
        if (restart) {
          await validateFolders(action.options, this.file);
          await node.stop();
          const doc = await loadDoc(this.file, { readOnly: true });
          try {
            await writeDoc(this.file, { ...doc, config: { ...doc.config, ...patch } });
            await this.loadNode();
          } catch (error) {
            await writeDoc(this.file, doc);
            await this.loadNode();
            throw error;
          }
        } else {
          await this.applyLiveSettings(patch, previous);
        }
        this.activity.ignore = new Set(this.node.config().monitorIgnoreEvents);
        return { message: 'Settings saved' };
      }
      case 'profile':
        await this.switchProfile(action.file);
        return { message: 'Profile opened' };
      case 'monitorWindow':
        this.host.monitorWindow?.(this.file);
        break;
      case 'save':
        await node.save();
        return { message: 'Profile saved' };
      case 'clearLog':
        this.activity.entries = [];
        break;
      case 'mode':
        this.activity.mode = action.mode;
        break;
      case 'command':
        return command(
          action.line,
          node,
          (a) => this.execute(a),
          this.activity.mode,
          this.abort.signal,
          action.terminal,
        );
      case 'batch':
        return batch(node, action, this.host.copy);
      case 'refresh':
        await node.refreshShares();
        return { message: 'Library refreshed' };
      case 'open':
        await this.host.openFolder(node.config().downloadsDir);
        break;
      case 'search': {
        const text = queryText(action.value);
        if (!this.running) throw Error('Connect to Gnutella before searching.');
        const session = node.sendQuery(text);
        if (!session)
          throw Error('Waiting for peers. Try searching again once a peer connects.');
        return { session: session.id };
      }
      case 'browse': {
        if (!this.running) throw Error('Connect to Gnutella first.');
        const target = action.value.trim();
        if (!target) throw Error('Enter a peer address.');
        return { session: (await node.browsePeer(target)).id };
      }
      case 'connect': {
        if (!this.running) throw Error('Connect to Gnutella first.');
        const result = await node.connectToPeer(action.value.trim());
        return { message: result.message || result.peer + ' · ' + result.status };
      }
      case 'block':
        node.blockIp(action.value);
        await node.save();
        break;
      case 'unblock':
        node.unblockIp(action.value);
        await node.save();
        break;
      case 'close':
        if (action.id) node.clearResults(action.id);
        break;
      case 'magnet':
        this.host.copy(buildMagnetUri(node.getResult(action.number)));
        return { message: 'Magnet link copied' };
      case 'shareMagnet': {
        const share = node.getShares().find((item) => item.index === action.index);
        if (!share) throw Error('Shared file no longer available.');
        this.host.copy(
          buildMagnetUri({
            fileName: share.name,
            fileSize: share.size,
            sha1Urn: share.sha1Urn,
          }),
        );
        return { message: 'Magnet link copied' };
      }
      case 'download': {
        const dest = action.destination?.trim();
        if (dest) {
          if (!isAbsolute(dest)) throw Error('Enter an absolute path with a file name.');
          const hit = node.getResult(action.number);
          if (hit.sha1Urn && node.getDownloadJobs().some((job) => job.sha1Urn === hit.sha1Urn))
            throw Error(
              'This file is already in Downloads. Remove its entry to choose another location.',
            );
          const exists = await lstat(dest).then(
            () => true,
            (error) => {
              if (error?.code === 'ENOENT') return false;
              throw error;
            },
          );
          if (
            exists ||
            node.getDownloadJobs().some((job) => resolve(job.destPath) === resolve(dest))
          )
            throw Error('Choose an unused destination.');
          if (!(await lstat(dirname(dest))).isDirectory())
            throw Error('Choose an existing parent folder.');
        }
        const job = await node.queueDownloadResult(action.number, dest);
        return { message: 'Added to downloads', output: job.id + ' · ' + job.destPath };
      }
      case 'pause':
        await node.pauseDownload(action.id);
        break;
      case 'resume':
        await node.resumeDownload(action.id);
        break;
      case 'remove':
        await node.removeDownload(action.id);
        break;
    }
    return {};
  }
}
