import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  ArrowDownToLine,
  CircleAlert,
  CircleCheck,
  Download,
  FolderOpen,
  LoaderCircle,
  Moon,
  Network,
  PanelLeft,
  Power,
  RadioTower,
  Search,
  Settings,
  Sun,
  Terminal,
  ListFilter,
  X,
  type LucideIcon,
} from 'lucide-react';
import { Details } from './Details';
import { Console } from './Console';
import { Sessions } from './Results';
import { Panel } from './Selection';
import {
  selectedSearches,
  type DesktopAction,
  type Bridge,
  type Page,
  type Snapshot,
  type View,
  type Inspect,
  type BatchKind,
} from '../contract';
import { SearchPage } from './Search';
import { Pages } from './Pages';
import { version } from '../../package.json';

const links: [Page, LucideIcon][] = [
  ['Search', Search],
  ['Downloads', ArrowDownToLine],
  ['Library', FolderOpen],
  ['Network', Network],
  ['Activity', Activity],
];
export type ScreenProps = {
  data: Snapshot;
  view: View;
  act: (command: DesktopAction) => Promise<boolean>;
  go: (page: Page, id?: string) => void;
  busy: boolean;
  pick: Bridge['pick'];
  inspect: (item?: Inspect, saveAs?: boolean) => void;
  batch: (kind: BatchKind, ids: string[], done?: () => void) => void;
};

function initialTheme() {
  try {
    return localStorage.getItem('theme') === 'dark';
  } catch {
    return false;
  }
}
export function App({ bridge }: { bridge: Bridge }) {
  const [view, setView] = useState<View>({ page: 'Search' });
  const [dialog, setDialog] = useState<'commands' | 'sessions'>();
  const [saveAs, setSaveAs] = useState(false);
  const [confirm, setConfirm] = useState<{
    kind: BatchKind;
    ids: string[];
    done?: () => void;
  }>();
  const [state, setState] = useState<Snapshot>();
  const [dark, setDark] = useState(initialTheme);
  const [compact, setCompact] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; error: boolean }>();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  const refresh = useRef(() => {});
  const go = (page: Page, id?: string) => setView({ page, id });
  useEffect(() => {
    let live = true,
      loading = false,
      again = false;
    let poll = true;
    async function load() {
      if (!live) return;
      if (loading) {
        again = true;
        return;
      }
      loading = true;
      try {
        const next = await bridge.snapshot({ ...view, completing: dialog === 'commands' });
        if (live) {
          poll = next.running;
          setState(next);
          if (view.id && !selectedSearches(next.sessions, view.id).length)
            setView((current) => (current === view ? { page: 'Search' } : current));
          setFailure('');
        }
      } catch (error) {
        poll = true;
        if (live) setFailure(String(error));
      } finally {
        loading = false;
        if (again && live) {
          again = false;
          void load();
        }
      }
    }
    refresh.current = load;
    const off = bridge.subscribe(load);
    void load();
    const timer = setInterval(() => {
      if (poll) void load();
    }, 1250);
    return () => {
      live = false;
      off();
      clearInterval(timer);
    };
  }, [bridge, view, dialog]);
  useEffect(() => {
    if (!feedback) return;
    const timer = setTimeout(() => setFeedback(undefined), feedback.error ? 6500 : 3200);
    return () => clearTimeout(timer);
  }, [feedback]);
  useEffect(() => {
    const shortcut = (e: KeyboardEvent) => {
      if (document.querySelector('dialog[open]')) return;
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        setDialog('commands');
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setView((old) => (old.page === 'Search' ? old : { page: 'Search' }));
        requestAnimationFrame(() =>
          document.querySelector<HTMLInputElement>('#query')?.focus(),
        );
      }
    };
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, []);
  async function act(command: DesktopAction) {
    if (busy) return false;
    setBusy(true);
    setFeedback(undefined);
    try {
      const reply = await bridge.act(command);
      if (reply.session)
        setView((current) =>
          current === view ? { page: 'Search', id: reply.session } : current,
        );
      if (reply.message) setFeedback({ text: reply.message, error: !!reply.failed?.length });
      return !reply.failed?.length;
    } catch (error) {
      setFeedback({
        text: error instanceof Error ? error.message : String(error),
        error: true,
      });
      return false;
    } finally {
      refresh.current();
      setBusy(false);
    }
  }
  if (!state) return <div className="boot">{failure || 'Opening Gnutonium…'}</div>;
  const running = state.running;
  const peers = state.peers.length;
  const active = state.jobs.filter(
    (job) => job.status === 'active' || job.status === 'queued',
  ).length;
  function inspect(item?: Inspect, as = false) {
    setSaveAs(as);
    setView({ ...view, inspect: item });
  }
  async function runBatch(kind: BatchKind, ids: string[], done?: () => void) {
    if (await act({ type: 'batch', kind, ids })) done?.();
  }
  function batch(kind: BatchKind, ids: string[], done?: () => void) {
    if (kind === 'remove' || kind === 'close') setConfirm({ kind, ids, done });
    else void runBatch(kind, ids, done);
  }
  const props: ScreenProps = {
    view,
    act,
    go,
    data: state,
    busy,
    inspect,
    batch,
    pick: bridge.pick,
  };
  const closeDialog = () => setDialog(undefined);
  return (
    <div className={`app ${dark ? 'dark' : ''} ${compact ? 'compact' : ''}`}>
      <aside>
        <div className="brand">
          <img alt="Gnutonium" src="./brand.png" />
        </div>
        <nav>
          {links.map(([page, Icon]) => (
            <button
              key={page}
              title={page}
              aria-label={page}
              aria-current={view.page === page ? 'page' : undefined}
              onClick={() => go(page)}
            >
              <Icon />
              <span>{page}</span>
              {page === 'Downloads' && active > 0 && <b>{active}</b>}
            </button>
          ))}
        </nav>
        <div className="sessions">
          {state.sessions.length > 0 && (
            <>
              <h4>Open searches</h4>
              <button
                className="manage"
                title="Manage searches"
                onClick={() => setDialog('sessions')}
              >
                <ListFilter />
                <span>Manage searches</span>
              </button>
              <button
                className={view.id === 'all' ? 'selected' : ''}
                title="All results"
                onClick={() => go('Search', 'all')}
              >
                <Search />
                <span>All results</span>
                <small>{state.totalResults}</small>
              </button>
            </>
          )}
          {state.sessions.map((s) => (
            <div key={s.id} className={view.id === s.id ? 'selected' : ''}>
              <button title={s.search} onClick={() => go('Search', s.id)}>
                <Search size={15} />
                <span>
                  q{s.number} · {s.search}
                </span>
                <small>{s.resultCount}</small>
              </button>
              <button title="Close search" onClick={() => act({ type: 'close', id: s.id })}>
                <X size={14} />
              </button>
            </div>
          ))}
        </div>
        <nav className="bottom">
          <button title="Commands (Ctrl/⌘ Shift P)" onClick={() => setDialog('commands')}>
            <Terminal />
            <span>Commands</span>
          </button>
          <button
            title="Settings"
            aria-current={view.page === 'Settings' ? 'page' : undefined}
            onClick={() => go('Settings')}
          >
            <Settings />
            <span>Settings</span>
          </button>
        </nav>
        <div className="version">Gnutonium v{version}</div>
      </aside>
      <main>
        <header>
          <button className="icon" title="Toggle sidebar" onClick={() => setCompact(!compact)}>
            <PanelLeft />
          </button>
          <i />
          <h1>{view.page}</h1>
          <button
            className="icon theme"
            title={dark ? 'Light mode' : 'Dark mode'}
            onClick={() => {
              setDark(!dark);
              try {
                localStorage.setItem('theme', dark ? 'light' : 'dark');
              } catch {}
            }}
          >
            {dark ? <Sun /> : <Moon />}
          </button>
          <i />
          <span className="status">
            <em className={running ? (peers ? 'online' : 'waiting') : ''} />
            {!running ? 'Offline' : peers ? 'Connected' : 'Finding peers'}
          </span>
          <button
            className={running ? '' : 'primary'}
            disabled={busy}
            onClick={() => act({ type: running ? 'stop' : 'start' })}
          >
            <Power />
            {running ? 'Disconnect' : 'Connect'}
          </button>
        </header>
        <div className="content" key={state.profile + view.page}>
          {failure && <p role="alert">{failure}</p>}
          {view.page === 'Search' ? <SearchPage {...props} /> : <Pages {...props} />}
        </div>
        <footer>
          <button onClick={() => go('Network')}>
            <RadioTower />
            {peers} peer{peers === 1 ? '' : 's'}
          </button>
          <button onClick={() => go('Library')}>
            <FolderOpen />
            {state.shared} shared
          </button>
          <button onClick={() => go('Downloads')}>
            <Download />
            {active} pending
          </button>
          {busy && <LoaderCircle className="spin" />}
        </footer>
      </main>
      {view.inspect && <Details {...props} saveAs={saveAs} />}
      <Console
        key={state.profile}
        open={dialog === 'commands'}
        data={state}
        bridge={bridge}
        close={closeDialog}
        refresh={() => refresh.current()}
      />
      {dialog === 'sessions' && <Sessions {...props} close={closeDialog} />}
      {confirm && (
        <Panel
          title={confirm.kind === 'remove' ? 'Remove downloads?' : 'Clear searches?'}
          close={() => setConfirm(undefined)}
        >
          <p>
            {confirm.ids.length} selected.{' '}
            {confirm.kind === 'remove'
              ? 'Incomplete files will be deleted. Completed files stay on disk.'
              : 'These results will be discarded. Downloads keep running.'}
          </p>
          <div className="tools">
            <button onClick={() => setConfirm(undefined)}>Cancel</button>
            <button
              className="danger"
              disabled={busy}
              onClick={() => {
                setConfirm(undefined);
                void runBatch(confirm.kind, confirm.ids, confirm.done);
              }}
            >
              {confirm.kind === 'remove' ? 'Remove' : 'Clear'}
            </button>
          </div>
        </Panel>
      )}
      {feedback && (
        <div className="toast" role={feedback.error ? 'alert' : 'status'}>
          {feedback.error ? <CircleAlert /> : <CircleCheck />}
          {feedback.text}
          <button className="icon" title="Dismiss" onClick={() => setFeedback(undefined)}>
            <X />
          </button>
        </div>
      )}
    </div>
  );
}
