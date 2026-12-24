import { useEffect, useState } from 'react';
import {
  FolderOpen,
  Save,
  Settings2,
  HardDrive,
  Network,
  Globe,
  ArrowDownToLine,
} from 'lucide-react';
import { networkModes, type Preferences } from '../contract';
import type { ScreenProps } from './App';
import { Discovery } from './Discovery';
import { Panel } from './Selection';

const groups = [
  ['General', Settings2],
  ['Network', Network],
  ['Transfers', ArrowDownToLine],
  ['Folders', HardDrive],
  ['Discovery', Globe],
] as const;
type Group = (typeof groups)[number][0];
const modeHelp = {
  auto: 'Let Gnutonium decide',
  leaf: 'Search, download and share without relaying searches for others.',
  ultra: 'Relay searches and accept leaf clients. This uses more bandwidth.',
};
type Numeric = {
  [K in keyof Preferences]-?: NonNullable<Preferences[K]> extends number ? K : never;
}[keyof Preferences];
export function Settings({ data, act, pick, busy }: ScreenProps) {
  const [group, setGroup] = useState<Group>('General');
  const [options, setOptions] = useState(data.options);
  const [profile, setProfile] = useState<string>();
  const [confirm, setConfirm] = useState(false);
  const [ignoreText, setIgnoreText] = useState(data.options.monitorIgnoreEvents.join(', '));
  const saved = JSON.stringify({
    ...data.options,
    caches: [],
  });
  useEffect(() => {
    setOptions(data.options);
    setIgnoreText(data.options.monitorIgnoreEvents.join(', '));
  }, [saved]);
  const locked = data.running || busy;
  const pathsChanged =
    options.dataDir !== data.options.dataDir ||
    options.downloadsDir !== data.options.downloadsDir ||
    options.incompleteDownloadsDir !== data.options.incompleteDownloadsDir;
  const set = <K extends keyof Preferences>(key: K, value: Preferences[K]) =>
    setOptions((prev) => ({ ...prev, [key]: value }));
  const number = (
    key: Numeric,
    label: string,
    max: number,
    hint?: string,
    offline = false,
    optional = key === 'advertisedPort' || key === 'maxUltrapeerConnections',
  ) => (
    <label className="row">
      <span className="grow">
        {label}
        <small>{hint}</small>
      </span>
      <input
        type="number"
        min={1}
        max={max}
        required={!optional}
        placeholder={optional ? 'Auto' : ''}
        disabled={offline && locked}
        value={options[key] ?? ''}
        onChange={(e) =>
          set(
            key,
            e.target.value === ''
              ? (undefined as Preferences[typeof key])
              : Number(e.target.value),
          )
        }
      />
    </label>
  );
  function folder(
    key: 'dataDir' | 'downloadsDir' | 'incompleteDownloadsDir',
    label: string,
    hint: string,
  ) {
    return (
      <div className="row folder">
        <label htmlFor={key}>
          {label}
          <small>{hint}</small>
        </label>
        <input
          id={key}
          required
          disabled={locked}
          value={data.running ? data.options[key] : options[key]}
          onChange={(e) => set(key, e.target.value)}
        />
        <button
          type="button"
          title={'Choose ' + label}
          aria-label={'Choose ' + label}
          disabled={locked}
          onClick={async () => {
            const path = await pick('directory');
            if (path) set(key, path);
          }}
        >
          <FolderOpen />
          Choose
        </button>
      </div>
    );
  }
  function toggle(key: 'enableTls' | 'verifyDownloads', label: string, hint: string) {
    return (
      <label className="row">
        <span className="grow">
          {label}
          <small>{hint}</small>
        </span>
        <input
          type="checkbox"
          checked={options[key]}
          onChange={(e) => set(key, e.target.checked)}
        />
      </label>
    );
  }
  async function save() {
    const next = {
      ...options,
      monitorIgnoreEvents: ignoreText.split(/[,\s]+/).filter(Boolean),
      caches: data.options.caches,
    };
    if (pathsChanged && !confirm) {
      setConfirm(true);
      return;
    }
    setConfirm(false);
    if (await act({ type: 'settings', options: next })) {
      setIgnoreText(next.monitorIgnoreEvents.join(', '));
    }
  }
  return (
    <div className="preferences">
      <div className="filters tabs">
        {groups.map(([key, Icon]) => (
          <button key={key} aria-pressed={key === group} onClick={() => setGroup(key)}>
            <Icon />
            {key}
          </button>
        ))}
      </div>
      {data.running && group !== 'Discovery' && (
        <p className="notice">
          {pathsChanged
            ? 'Disconnect to review and save your pending folder changes.'
            : 'Disconnect to change network and folder settings.'}
        </p>
      )}
      <div hidden={group !== 'Discovery'}>
        <Discovery data={data} busy={busy} act={act} />
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        {group === 'General' && (
          <>
            <h3>Desktop profile</h3>
            <div className="card">
              <div className="row">
                <span className="grow">
                  Configuration file<small>{data.profile}</small>
                </span>
                <button
                  type="button"
                  disabled={locked}
                  onClick={async () => {
                    const file = await pick('profile');
                    if (file) setProfile(file);
                  }}
                >
                  Open profile…
                </button>
              </div>
              <div className="row">
                <span className="grow">
                  Servent ID<small>{data.identity}</small>
                </span>
                <button type="button" disabled={locked} onClick={() => setProfile('')}>
                  Startup profile
                </button>
                <button
                  type="button"
                  disabled={busy}
                  title="Persist the current profile, remembered peers and queue now"
                  onClick={() => act({ type: 'save' })}
                >
                  <Save />
                  Save now
                </button>
              </div>
            </div>
            {data.tray && (
              <>
                <h3>System tray</h3>
                <div className="card">
                  {(
                    [
                      ['minimizeToTray', 'Minimize to tray'],
                      ['closeToTray', 'Close to tray'],
                    ] as const
                  ).map(([key, label]) => (
                    <label className="row" key={key}>
                      <span className="grow">{label}</span>
                      <input
                        type="checkbox"
                        checked={data.tray?.[key]}
                        disabled={busy}
                        onChange={(e) =>
                          act({ type: 'trayPreference', key, enabled: e.target.checked })
                        }
                      />
                    </label>
                  ))}
                </div>
                <small>
                  Downloads and sharing continue in the tray. Choose Quit Gnutonium from the
                  tray menu to exit.
                </small>
              </>
            )}
            <h3>Activity</h3>
            <div className="card">
              <label className="row">
                <span className="grow">
                  Ignored events
                  <small>
                    Hide new entries in Activity and Commands without blocking traffic. Enter
                    comma-separated tags such as RX:QUERY or PONG.
                  </small>
                  <input
                    value={ignoreText}
                    onChange={(e) => setIgnoreText(e.target.value)}
                    placeholder="No exclusions"
                  />
                </span>
              </label>
            </div>
          </>
        )}
        {group === 'Network' && (
          <>
            <h3>Connection</h3>
            <div className="card">
              <label className="row">
                <span className="grow">
                  Listen on IPv4<small>0.0.0.0 listens on all local interfaces.</small>
                </span>
                <input
                  required
                  value={options.listenHost}
                  disabled={locked}
                  onChange={(e) => set('listenHost', e.target.value)}
                />
              </label>
              {number('listenPort', 'Listening port', 65535, undefined, true)}
              <label className="row">
                <span className="grow">
                  Advertised IPv4
                  <small>Leave blank to detect the public address automatically.</small>
                </span>
                <input
                  placeholder="Auto"
                  value={options.advertisedHost || ''}
                  disabled={locked}
                  onChange={(e) => set('advertisedHost', e.target.value || undefined)}
                />
              </label>
              {number(
                'advertisedPort',
                'Advertised port',
                65535,
                'Leave blank to use the listening port.',
                true,
              )}
              {toggle(
                'enableTls',
                'Enable TLS',
                'Allow encrypted connections with compatible peers.',
              )}
            </div>
            <h3>Routing</h3>
            <div className="card">
              <label className="row">
                <span className="grow">
                  Network mode
                  <small>{modeHelp[options.mode]}</small>
                </span>
                <select
                  value={options.mode}
                  disabled={locked}
                  onChange={(e) => set('mode', e.target.value as Preferences['mode'])}
                >
                  {Object.entries(networkModes).map(([mode, label]) => (
                    <option key={mode} value={mode}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              {number(
                'maxUltrapeerConnections',
                'Ultrapeer connection limit',
                65535,
                'Leave blank for 3 as a leaf or 40 as an ultrapeer.',
                true,
              )}
              {number(
                'maxLeafConnections',
                'Leaf connection limit',
                65535,
                'Applies while acting as an ultrapeer.',
                true,
              )}
              {number(
                'maxTtl',
                'Maximum TTL',
                255,
                'Maximum number of hops for relayed messages.',
                true,
              )}
            </div>
          </>
        )}
        {group === 'Transfers' && (
          <>
            <h3>Download management</h3>
            <div className="card">
              {number('downloadQueueSize', 'Simultaneous downloads', 100)}
              {number('downloadMaxActivePerHost', 'Active transfers per host', 100)}
              {number(
                'downloadRetryLimit',
                'Retry limit',
                2147483647,
                'Consecutive attempts without progress.',
              )}
              {number('downloadRetryBackoffSec', 'Retry delay (seconds)', 2147483)}
              {number('downloadIdleTimeoutMs', 'Idle timeout (milliseconds)', 2147483647)}
              {toggle(
                'verifyDownloads',
                'Verify downloads',
                'Check completed files against available SHA1 hashes.',
              )}
            </div>
          </>
        )}
        {group === 'Folders' && (
          <>
            <h3>Storage and sharing</h3>
            <div className="card">
              {folder(
                'dataDir',
                'Data directory',
                'Contains the download queue and share index. Changing it switches histories.',
              )}
              {folder(
                'downloadsDir',
                'Shared downloads',
                'Every file here is offered to peers when connected.',
              )}
              {folder(
                'incompleteDownloadsDir',
                'Incomplete downloads',
                'Keep partial files outside the shared folder.',
              )}
            </div>
          </>
        )}
        {group !== 'Discovery' && (
          <button
            className="primary save"
            disabled={busy || (data.running && (group === 'Folders' || pathsChanged))}
          >
            Save settings
          </button>
        )}
      </form>
      {confirm && (
        <Panel title="Change storage folders?" close={() => setConfirm(false)}>
          <p>
            Existing files stay in place. Retained downloads keep their existing paths.
            Changing the data directory selects a different queue. When you connect, peers can
            access files inside the shared folder below.
          </p>
          <code>{options.downloadsDir}</code>
          <div className="tools">
            <button onClick={() => setConfirm(false)}>Cancel</button>
            <button className="primary" onClick={save}>
              Apply folders
            </button>
          </div>
        </Panel>
      )}
      {profile !== undefined && (
        <Panel title="Switch profile?" close={() => setProfile(undefined)}>
          <p>
            Use a trusted Gnutonium configuration that is not open in another client. Review
            its shared folder before connecting. Unsaved settings will be discarded.
          </p>
          <code>{profile || 'Startup profile'}</code>
          <div className="tools">
            <button onClick={() => setProfile(undefined)}>Cancel</button>
            <button
              className="primary"
              onClick={() => {
                setProfile(undefined);
                void act({ type: 'profile', file: profile });
              }}
            >
              Open profile
            </button>
          </div>
        </Panel>
      )}
    </div>
  );
}
