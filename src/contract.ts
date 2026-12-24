import type {
  DownloadJob,
  NetworkStatus,
  PeerInfo,
  RuntimeConfig,
  SearchHit,
  SearchSession,
  ShareFile,
  DownloadStatus,
} from 'gnutonium';

export type Page = 'Search' | 'Downloads' | 'Library' | 'Network' | 'Activity' | 'Settings';
export type Inspect = { result: number } | { job: string };
export type View = { page: Page; id?: string; inspect?: Inspect; completing?: boolean };
export function selectedSearches(sessions: SearchSession[], id?: string) {
  if (!id) return [];
  if (id === 'all') return sessions;
  const ids = new Set(id.split(','));
  return sessions.filter((session) => ids.has(session.id));
}
export type Preferences = Pick<
  RuntimeConfig,
  | 'downloadQueueSize'
  | 'verifyDownloads'
  | 'listenPort'
  | 'enableTls'
  | 'listenHost'
  | 'advertisedHost'
  | 'advertisedPort'
  | 'mode'
  | 'maxLeafConnections'
  | 'maxTtl'
  | 'dataDir'
  | 'downloadsDir'
  | 'incompleteDownloadsDir'
  | 'downloadMaxActivePerHost'
  | 'downloadRetryLimit'
  | 'downloadRetryBackoffSec'
  | 'downloadIdleTimeoutMs'
  | 'monitorIgnoreEvents'
> & { caches: string[]; maxUltrapeerConnections?: number };
export const networkModes = {
  auto: 'Auto',
  leaf: 'Leaf',
  ultra: 'Ultrapeer',
} satisfies Record<Preferences['mode'], string>;
export type FileHit = Pick<
  SearchHit,
  | 'resultNo'
  | 'fileName'
  | 'fileSize'
  | 'remoteHost'
  | 'remotePort'
  | 'busy'
  | 'sha1Urn'
  | 'queryIdHex'
>;
export type Job = Pick<
  DownloadJob,
  'id' | 'fileName' | 'fileSize' | 'bytesCompleted' | 'status' | 'error'
> & { rate: number };
export type Mode = 'summary' | 'all' | 'downloads' | 'off';
export type Entry = { at: string; event: string; detail: string };
export type Stats = { jobs: Job[]; shared: number; libraryBytes: number; profile: string };
export type TrayPreferences = { closeToTray: boolean; minimizeToTray: boolean };
export type Snapshot = Stats & {
  tray?: TrayPreferences;
  running: boolean;
  network: NetworkStatus;
  peers: PeerInfo[];
  known: number;
  blocked: string[];
  sessions: SearchSession[];
  resultNumbers?: number[];
  resultsId?: string;
  results: FileHit[];
  info?: SearchHit | DownloadJob;
  shares: Pick<ShareFile, 'index' | 'name' | 'rel' | 'size' | 'sha1Urn'>[];
  activity: Entry[];
  activitySequence: number;
  mode: Mode;
  folder: string;
  options: Preferences;
  identity: string;
  totalResults: number;
  peerLimit: number;
};
export const statuses: DownloadStatus[] = [
  'active',
  'verifying',
  'failed',
  'verification_failed',
  'queued',
  'paused',
  'complete',
];
export type BatchKind = 'download' | 'magnet' | 'pause' | 'resume' | 'remove' | 'close';
export type Batch = { type: 'batch'; kind: BatchKind; ids: string[] };
export type Action =
  | { type: 'start' | 'stop' | 'refresh' | 'open' | 'clearLog' | 'save' | 'monitorWindow' }
  | { type: 'search' | 'connect' | 'browse' | 'block' | 'unblock' | 'addCache'; value: string }
  | { type: 'close' | 'pause' | 'resume' | 'remove'; id: string }
  | { type: 'download'; number: number; destination?: string }
  | { type: 'magnet'; number: number }
  | { type: 'shareMagnet'; index: number }
  | { type: 'settings'; options: Preferences }
  | { type: 'mode'; mode: Mode }
  | { type: 'profile'; file: string }
  | { type: 'command'; line: string; terminal?: boolean }
  | Batch;
export type DesktopAction =
  Action | { type: 'trayPreference'; key: keyof TrayPreferences; enabled: boolean };
export type Reply = {
  session?: string;
  message?: string;
  output?: string;
  quit?: boolean;
  failed?: string[];
};
export type Picker = 'directory' | 'profile';
export type DesktopRPC = {
  bun: {
    requests: {
      role: { params: null; response: string };
      cancel: { params: null; response: boolean };
      snapshot: { params: View; response: Snapshot };
      act: { params: DesktopAction; response: Reply };
      pick: { params: Picker; response: string };
      closeMonitor: { params: null; response: boolean };
      status: { params: null; response: Stats };
    };
    messages: {};
  };
  webview: { requests: {}; messages: { changed: null } };
};
export type Bridge = {
  cancel: () => void;
  snapshot: (view: View) => Promise<Snapshot>;
  act: (command: DesktopAction) => Promise<Reply>;
  subscribe: (refresh: () => void) => () => void;
  pick: (type: Picker) => Promise<string>;
};
