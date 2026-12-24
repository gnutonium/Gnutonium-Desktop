import { useRef, useState } from 'react';
import { Activity, Ban, FolderOpen, Link2, RadioTower, RefreshCw } from 'lucide-react';
import { Downloads } from './Transfers';
import { Settings } from './Settings';
import { modes } from '../commands';
import { networkModes } from '../contract';
import type { ScreenProps } from './App';
import { bytes, Empty } from './shared';

export function Pages(props: ScreenProps) {
  const { data, view, act, busy } = props;
  const [paused, setPaused] = useState<typeof data.activity>();
  const [category, setCategory] = useState('any');
  const [filter, setFilter] = useState('');
  const [peer, setPeer] = useState('');
  const blockInput = useRef<HTMLInputElement>(null);
  const [blocked, setBlocked] = useState('');
  const folder = (
    <button onClick={() => act({ type: 'open' })}>
      <FolderOpen />
      Open folder
    </button>
  );
  const match = (value: string) => value.toLowerCase().includes(filter.toLowerCase());
  const input = (
    <input
      type="search"
      placeholder={'Filter ' + view.page.toLowerCase()}
      value={filter}
      onChange={(e) => setFilter(e.target.value)}
    />
  );
  const activity = (paused ?? data.activity).filter(
    (e) =>
      (data.mode !== 'downloads' ||
        e.event.startsWith('DOWNLOAD_') ||
        e.detail.includes('DOWNLOAD_MANAGER')) &&
      match(e.event.replaceAll('_', ' ') + ' ' + e.event + ' ' + e.detail) &&
      (category === 'any' ||
        (category === 'downloads'
          ? e.event.startsWith('DOWNLOAD_') || e.detail.includes('DOWNLOAD_MANAGER')
          : category === 'queries'
            ? e.event.startsWith('QUERY_')
            : category === 'traffic'
              ? /PEER_MESSAGE|PONG|PING_SENT/.test(e.event)
              : e.event === 'HANDSHAKE_DEBUG')),
  );
  switch (view.page) {
    case 'Downloads':
      return <Downloads {...props} />;
    case 'Settings':
      return <Settings {...props} />;
    case 'Library': {
      const shares = data.shares.filter((item) => match(item.rel));
      return (
        <>
          <div className="tools">
            {input}
            <small>
              {data.shared} files · {bytes(data.libraryBytes)}
            </small>
            <button disabled={busy} onClick={() => act({ type: 'refresh' })}>
              <RefreshCw />
              Rescan
            </button>
            {folder}
          </div>
          <p>Gnutonium shares this folder while connected, including completed downloads.</p>
          <code>{data.folder}</code>
          {shares.length ? (
            <table>
              <thead>
                <tr>
                  <th>File name</th>
                  <th>Size</th>
                  <th>Magnet</th>
                </tr>
              </thead>
              <tbody>
                {shares.map((item) => (
                  <tr key={item.index}>
                    <td>
                      <bdi>{item.rel}</bdi>
                    </td>
                    <td>{bytes(item.size)}</td>
                    <td>
                      <button
                        className="icon"
                        title="Copy magnet link"
                        onClick={() => act({ type: 'shareMagnet', index: item.index })}
                      >
                        <Link2 />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <Empty
              icon={FolderOpen}
              title={filter ? 'No matches' : 'Your shared folder is empty'}
              text="To share a file, place it in this folder and select Rescan."
            />
          )}
        </>
      );
    }
    case 'Network':
      return (
        <>
          <div className="sectionTitle">
            <h3>Peers</h3>
            <small>
              {data.peers.length} connected · {data.known} known
            </small>
          </div>
          <div className="metrics">
            <div>
              <small>Connections</small>
              <strong>
                {data.peers.length} / {data.peerLimit}
              </strong>
            </div>
            <div>
              <small>{data.running ? 'Current role' : 'Network mode'}</small>
              <strong>
                {data.running
                  ? data.network.role === 'ultrapeer'
                    ? 'Ultrapeer'
                    : 'Leaf'
                  : networkModes[data.options.mode]}
              </strong>
            </div>
            <div>
              <small>Search results</small>
              <strong>{data.totalResults}</strong>
            </div>
            <div>
              <small>Library</small>
              <strong>{bytes(data.libraryBytes)}</strong>
            </div>
          </div>
          {data.running && (
            <p>
              {networkModes[data.network.mode]} mode · Inbound TCP {data.network.reachability}
              {data.network.mode === 'auto' &&
                data.network.reason &&
                ' · ' + data.network.reason}
            </p>
          )}
          <form
            className="tools"
            onSubmit={async (e) => {
              e.preventDefault();
              if (await act({ type: 'connect', value: peer })) setPeer('');
            }}
          >
            <input
              required
              value={peer}
              onChange={(e) => setPeer(e.target.value)}
              placeholder="Peer address (host:port)"
            />
            <button disabled={!data.running || busy}>Add peer</button>
            <button
              type="button"
              disabled={!data.running || busy || !peer.trim()}
              onClick={() => act({ type: 'browse', value: peer })}
            >
              Browse host
            </button>
          </form>
          {data.peers.length ? (
            <div className="card">
              {data.peers.map((p) => (
                <div className="row" key={p.key}>
                  <span className="grow">
                    <strong>
                      {p.key} · {p.remoteLabel}
                    </strong>
                    <small>
                      {p.role} · {p.outbound ? 'Outbound' : 'Inbound'} {p.tls ? '· TLS' : ''} ·{' '}
                      {p.compression ? 'Compressed · ' : ''}
                      {p.userAgent || 'Unknown client'}
                    </small>
                  </span>
                  {p.browseTarget && (
                    <button
                      disabled={busy}
                      onClick={() => act({ type: 'browse', value: p.browseTarget! })}
                    >
                      Browse
                    </button>
                  )}
                  <button
                    className="icon"
                    title="Review IP to block"
                    disabled={busy}
                    onClick={() => {
                      setBlocked(
                        p.remoteLabel
                          .slice(0, p.remoteLabel.lastIndexOf(':'))
                          .replace(/^::ffff:/i, ''),
                      );
                      blockInput.current?.focus();
                    }}
                  >
                    <Ban />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <Empty
              icon={RadioTower}
              title={data.running ? 'Finding peers' : 'Offline'}
              text={
                data.running
                  ? 'Peer discovery runs in the background. You can also enter a peer address above.'
                  : 'Use Connect to start peer discovery.'
              }
            />
          )}
          <h3>Blocked IP addresses</h3>
          <form
            className="tools"
            onSubmit={async (e) => {
              e.preventDefault();
              if (await act({ type: 'block', value: blocked.trim() })) setBlocked('');
            }}
          >
            <input
              required
              ref={blockInput}
              value={blocked}
              onChange={(e) => setBlocked(e.target.value)}
              placeholder="IPv4 address"
            />
            <button disabled={busy}>Block IP</button>
          </form>
          {data.blocked.map((ip) => (
            <div className="row" key={ip}>
              <strong className="grow">{ip}</strong>
              <button onClick={() => act({ type: 'unblock', value: ip })}>Unblock</button>
            </div>
          ))}
        </>
      );
    case 'Activity':
      return (
        <>
          <div className="filters tabs">
            {modes.map((mode) => (
              <button
                key={mode}
                aria-pressed={data.mode === mode}
                onClick={() => {
                  setCategory('any');
                  setPaused(undefined);
                  void act({ type: 'mode', mode });
                }}
              >
                {mode === 'all' ? 'Full traffic' : mode[0].toUpperCase() + mode.slice(1)}
              </button>
            ))}
          </div>
          <p>
            Recording{' '}
            {data.mode === 'off'
              ? 'is off'
              : data.mode === 'all'
                ? 'protocol messages, handshakes, searches and transfers'
                : data.mode === 'downloads'
                  ? 'download events only'
                  : 'connection and transfer highlights'}
            . Last 500 events stay in memory.
          </p>
          <div className="tools">
            {input}
            <select
              aria-label="Filter events"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              {['any', 'downloads', 'queries', 'traffic', 'handshakes'].map((key) => (
                <option key={key} value={key}>
                  {key === 'any' ? 'All categories' : key}
                </option>
              ))}
            </select>
            <button onClick={() => setPaused(paused ? undefined : data.activity)}>
              {paused ? 'Resume' : 'Freeze'}
            </button>
            <button
              onClick={() => {
                setPaused(undefined);
                void act({ type: 'clearLog' });
              }}
            >
              Clear
            </button>
          </div>
          {activity.length ? (
            <table>
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Event</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {activity.map((entry, i) => (
                  <tr key={entry.at + i}>
                    <td>{new Date(entry.at).toLocaleTimeString()}</td>
                    <td>{entry.event.replaceAll('_', ' ').toLowerCase()}</td>
                    <td>{entry.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <Empty
              icon={Activity}
              title={filter ? 'No matching events' : 'No recent activity'}
              text={
                filter
                  ? 'Try a different word or clear the filter.'
                  : 'Network and download events will appear here.'
              }
            />
          )}
        </>
      );
  }
}
