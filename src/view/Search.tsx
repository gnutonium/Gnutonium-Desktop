import { useState } from 'react';
import {
  ArrowUpRight,
  File,
  FileText,
  Film,
  FolderOpen,
  Image,
  Layers3,
  Music,
  Network,
  RadioTower,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { ScreenProps } from './App';
import { selectedSearches } from '../contract';
import { Scenery } from './Scenery';
import { Results } from './Results';
import { bytes } from './shared';
import { version } from '../../package.json';

const types = [
  ['All files', Layers3],
  ['Audio', Music],
  ['Video', Film],
  ['Images', Image],
  ['Documents', FileText],
  ['Other', File],
] as const;
function category(name: string) {
  const dot = name.lastIndexOf('.');
  if (dot <= 0) return 'Other';
  const ext = name.slice(dot + 1).toLowerCase();
  if (/^(mp3|aac|ogg|m4a|flac|wav|opus|aiff)$/.test(ext)) return 'Audio';
  if (/^(avi|mp4|mkv|mov|webm|mpg|mpeg|m4v|wmv)$/.test(ext)) return 'Video';
  if (/^(png|jpe?g|gif|webp|svg|tiff?|avif|bmp|heic)$/.test(ext)) return 'Images';
  if (/^(txt|md|pdf|epub|docx?|rtf|odt|pptx?|xlsx?|csv)$/.test(ext)) return 'Documents';
  return 'Other';
}
export function SearchPage(props: ScreenProps) {
  const { data, view, act, go, busy } = props;
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('All files');
  const sessions = selectedSearches(data.sessions, view.id);
  const showingResults = sessions.length > 0;
  const hits = (data.resultsId === view.id ? data.results : []).filter(
    (h) => filter === 'All files' || category(h.fileName) === filter,
  );
  const connected = data.peers.length > 0;
  return (
    <>
      <section className={showingResults ? 'searchBox' : 'hero'}>
        {!showingResults && (
          <>
            <Scenery />
            <div className="intro">
              <h2>Gnutonium {version}</h2>
              <p>
                {data.known.toLocaleString()} known {data.known === 1 ? 'peer' : 'peers'} ·{' '}
                {bytes(data.libraryBytes)} in your library
              </p>
            </div>
          </>
        )}
        <form
          className="query"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await act({ type: 'search', value: query }))
              setQuery((current) => (current === query ? '' : current));
          }}
        >
          <Search />
          <input
            id="query"
            aria-label="Search the network"
            placeholder="Enter keywords or paste a magnet link"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            maxLength={2048}
            required
          />
          {query && (
            <button type="button" className="icon" title="Clear" onClick={() => setQuery('')}>
              <X />
            </button>
          )}
          <button className="primary" disabled={busy}>
            Search
          </button>
        </form>
      </section>
      <div className="filters">
        {types.map(([type, Icon]) => (
          <button key={type} aria-pressed={type === filter} onClick={() => setFilter(type)}>
            <Icon />
            {type}
          </button>
        ))}
      </div>
      {showingResults ? (
        <Results key={view.id} {...props} hits={hits} sessions={sessions} />
      ) : (
        <>
          <div className="sectionTitle">
            <h3>{data.running ? 'Network overview' : 'Before you connect'}</h3>
          </div>
          <div className="card guide">
            <button onClick={() => go('Network')}>
              <span className="tile green">
                <RadioTower />
              </span>
              <span>
                <strong>
                  {connected
                    ? 'Connected to ' +
                      data.peers.length +
                      (data.peers.length === 1 ? ' peer' : ' peers')
                    : data.running
                      ? 'Looking for peers'
                      : 'Connect to Gnutella'}
                </strong>
                <small>
                  {connected
                    ? 'View connections or browse a peer’s shared files.'
                    : data.running
                      ? 'Discovery is running. You can also add a peer manually.'
                      : 'Use Connect to start peer discovery and search for files.'}
                </small>
              </span>
              <ArrowUpRight />
            </button>
            <button onClick={() => go('Library')}>
              <span className="tile blue">
                <FolderOpen />
              </span>
              <span>
                <strong>Shared folder</strong>
                <small>
                  Every file in your shared downloads folder is available to peers while
                  connected.
                </small>
              </span>
              <ArrowUpRight />
            </button>
            <button onClick={() => go('Settings')}>
              <span className="tile lime">
                {data.options.verifyDownloads ? <ShieldCheck /> : <Network />}
              </span>
              <span>
                <strong>
                  Download verification is {data.options.verifyDownloads ? 'on' : 'off'}
                </strong>
                <small>
                  {data.options.verifyDownloads
                    ? 'Gnutonium checks downloaded files when a SHA1 hash is available.'
                    : 'Enable hash checks in Settings.'}
                </small>
              </span>
              <ArrowUpRight />
            </button>
          </div>
        </>
      )}
    </>
  );
}
